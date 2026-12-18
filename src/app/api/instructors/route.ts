import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { embedText, buildEmbedText } from '@/lib/gemini';

export const maxDuration = 60;

// GET list instructors (with filters)
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const competency = searchParams.get('competency');
    const q = searchParams.get('q');

    let where: any = {};
    if (q) {
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { summary: { contains: q, mode: 'insensitive' } },
      ];
    }
    if (competency) {
      where.competencies = { some: { competency: { name: { equals: competency } } } };
    }

    const instructors = await prisma.instructor.findMany({
      where,
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        photo_url: true,
        summary: true,
        years_exp: true,
        location: true,
        availability: true,
        cv_file_url: true,
        created_at: true,
        updated_at: true,
        competencies: {
          select: {
            level: true,
            competency: {
              select: {
                id: true,
                name: true,
                category: true,
              },
            },
          },
        },
        certifications: {
          select: {
            id: true,
            name: true,
            issuer: true,
            year: true,
            valid_until: true,
            order_index: true,
          },
        },
      },
      orderBy: { created_at: 'desc' },
      take: 100,
    });

    instructors.forEach((i: any) => {
      if (Array.isArray(i.certifications)) {
        i.certifications.sort((a: any, b: any) => (a.order_index ?? 0) - (b.order_index ?? 0));
      }
    });

    return NextResponse.json(instructors, {
      headers: {
        'Cache-Control': 'public, s-maxage=10, stale-while-revalidate=30',
      },
    });
  } catch (e: any) {
    console.error('GET /api/instructors ERROR:', e);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

// POST: save instructor from reviewed JSON + generate embedding
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { name, email, phone, years_exp, location, availability, summary,
            competencies, certifications, experience_highlights, teaching_topics, cv_file_url, cv_raw_text } = body;

    if (!name || !String(name).trim()) {
      return NextResponse.json({ error: 'Nama instruktur wajib diisi' }, { status: 400 });
    }

    // Ensure unique constraint on email is removed so shared company emails (e.g. info@fiqry.com) can be saved
    try {
      await prisma.$executeRawUnsafe(`ALTER TABLE "Instructor" DROP CONSTRAINT IF EXISTS "Instructor_email_key"`);
      await prisma.$executeRawUnsafe(`DROP INDEX IF EXISTS "Instructor_email_key"`);
    } catch {
      // Ignore if already dropped or insufficient privileges
    }

    // upsert competencies & deduplicate by competency id
    const compConnect: { competency: { connect: { id: string } }; level: string | null }[] = [];
    const seenCompIds = new Set<string>();
    for (const c of competencies || []) {
      const rawName = typeof c === 'string' ? c : c?.name;
      const name2 = typeof rawName === 'string' ? rawName.trim() : '';
      if (!name2) continue;
      const lvl = typeof c === 'string' ? null : (c?.level ?? null);
      const comp = await prisma.competency.upsert({
        where: { name: name2 },
        update: {},
        create: { name: name2 },
      });
      if (!seenCompIds.has(comp.id)) {
        seenCompIds.add(comp.id);
        compConnect.push({ competency: { connect: { id: comp.id } }, level: lvl });
      }
    }

    // teaching topics: prefer explicit field, fallback to experience_highlights
    const topicsRaw: string[] = (teaching_topics && teaching_topics.length > 0)
      ? teaching_topics
      : (experience_highlights || []);
    const topicsCreate = topicsRaw
      .map((t: string) => (typeof t === 'string' ? t.trim() : ''))
      .filter(Boolean)
      .map((topic: string) => ({ topic }));

    // certifications: filter out empty names and preserve order_index
    const certsCreate = (certifications || [])
      .map((c: any, idx: number) => {
        const cname = typeof c === 'string' ? c.trim() : (c?.name ?? '').trim();
        if (!cname) return null;
        const parsedYear = c?.year !== undefined && c?.year !== null && c?.year !== '' ? Number(c.year) : null;
        return {
          name: cname,
          issuer: c?.issuer && typeof c.issuer === 'string' && c.issuer.trim() ? c.issuer.trim() : null,
          year: Number.isFinite(parsedYear) ? parsedYear : null,
          order_index: idx,
        };
      })
      .filter(Boolean) as { name: string; issuer: string | null; year: number | null; order_index: number }[];

    // embedding
    const embText = buildEmbedText({
      summary,
      competencies: (competencies || []).map((c: any) => (typeof c === 'string' ? c : c?.name)).filter(Boolean),
      certifications: certsCreate,
      experience_highlights,
      teaching_topics: topicsRaw,
    });
    let embedding: number[] | null = null;
    try { embedding = await embedText(embText); } catch (e) { console.error('embed err', e); }

    const normalizedEmail = email && typeof email === 'string' && email.trim() ? email.trim() : null;
    const parsedYearsExp = years_exp !== undefined && years_exp !== null && years_exp !== '' ? Number(years_exp) : null;

    const createData: any = {
      name: String(name).trim(),
      email: normalizedEmail,
      phone: phone && typeof phone === 'string' && phone.trim() ? phone.trim() : null,
      years_exp: Number.isFinite(parsedYearsExp) ? parsedYearsExp : null,
      location: location && typeof location === 'string' && location.trim() ? location.trim() : null,
      availability: availability && typeof availability === 'string' && availability.trim() ? availability.trim() : null,
      summary: summary && typeof summary === 'string' && summary.trim() ? summary.trim() : null,
      cv_file_url: cv_file_url || null,
      cv_raw_text: cv_raw_text || null,
      embedding: embedding ? JSON.stringify(embedding) : undefined,
      competencies: { create: compConnect },
      certifications: { create: certsCreate },
      teaching_topics: { create: topicsCreate },
    };

    const includeOpts = {
      competencies: { include: { competency: true } },
      certifications: true,
      teaching_topics: { orderBy: { created_at: 'asc' as const } },
    };

    let instructor;
    try {
      instructor = await prisma.instructor.create({
        data: createData,
        include: includeOpts,
      });
    } catch (createErr: any) {
      // Fallback if email unique constraint still triggers
      if (createErr?.code === 'P2002' && normalizedEmail) {
        instructor = await prisma.instructor.create({
          data: { ...createData, email: null },
          include: includeOpts,
        });
      } else {
        throw createErr;
      }
    }

    return NextResponse.json(instructor, { status: 201 });
  } catch (e: any) {
    console.error('POST /api/instructors ERROR:', e);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

