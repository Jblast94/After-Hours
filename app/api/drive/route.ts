import { NextResponse } from 'next/server';

const DRIVE_API = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3/files';
const FOLDER_NAME = 'After Hours Studio';

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  return token || null;
}

async function findOrCreateAppFolder(token: string): Promise<string> {
  const q = encodeURIComponent(
    `name='${FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`
  );
  const searchRes = await fetch(`${DRIVE_API}?q=${q}&fields=files(id,name)&spaces=drive`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!searchRes.ok) {
    const errText = await searchRes.text();
    throw new Error(`Google Drive search failed (${searchRes.status}): ${errText}`);
  }
  const searchData = (await searchRes.json()) as { files?: Array<{ id: string }> };
  if (searchData.files && searchData.files.length > 0) {
    return searchData.files[0].id;
  }

  const createRes = await fetch(`${DRIVE_API}?fields=id`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: FOLDER_NAME,
      mimeType: 'application/vnd.google-apps.folder',
    }),
  });
  if (!createRes.ok) {
    const errText = await createRes.text();
    throw new Error(`Unable to create Drive folder (${createRes.status}): ${errText}`);
  }
  const folder = (await createRes.json()) as { id: string };
  return folder.id;
}

export async function GET(req: Request) {
  const token = extractBearerToken(req);
  if (!token) {
    return NextResponse.json(
      { error: 'Missing Google Drive authorization token.' },
      { status: 401 }
    );
  }

  try {
    const url = new URL(req.url);
    const fileId = url.searchParams.get('fileId');
    const download = url.searchParams.get('download') === '1';

    if (fileId && download) {
      const metaRes = await fetch(
        `${DRIVE_API}/${encodeURIComponent(fileId)}?fields=id,name,mimeType`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!metaRes.ok) {
        return NextResponse.json(
          { error: 'Unable to fetch Drive file metadata.' },
          { status: metaRes.status }
        );
      }
      const meta = (await metaRes.json()) as { id: string; name: string; mimeType: string };

      const contentRes = await fetch(
        `${DRIVE_API}/${encodeURIComponent(fileId)}?alt=media`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!contentRes.ok) {
        return NextResponse.json(
          { error: 'Unable to download Drive file content.' },
          { status: contentRes.status }
        );
      }

      if (meta.mimeType === 'image/png' || meta.name.toLowerCase().endsWith('.png')) {
        const buf = Buffer.from(await contentRes.arrayBuffer());
        return NextResponse.json({
          file: meta,
          base64Content: buf.toString('base64'),
        });
      }

      const textContent = await contentRes.text();
      return NextResponse.json({
        file: meta,
        textContent,
      });
    }

    const folderId = await findOrCreateAppFolder(token);
    const q = encodeURIComponent(`'${folderId}' in parents and trashed=false`);
    const listRes = await fetch(
      `${DRIVE_API}?q=${q}&orderBy=modifiedTime desc&pageSize=30&fields=files(id,name,mimeType,size,modifiedTime)`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (!listRes.ok) {
      const errText = await listRes.text();
      throw new Error(`Drive list failed (${listRes.status}): ${errText}`);
    }
    const data = (await listRes.json()) as {
      files?: Array<{
        id: string;
        name: string;
        mimeType: string;
        size?: string;
        modifiedTime?: string;
      }>;
    };

    return NextResponse.json({
      folderId,
      files: data.files ?? [],
    });
  } catch (err) {
    console.error('Drive GET error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Google Drive request failed.' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const token = extractBearerToken(req);
  if (!token) {
    return NextResponse.json(
      { error: 'Missing Google Drive authorization token.' },
      { status: 401 }
    );
  }

  try {
    const body = (await req.json()) as {
      fileName?: string;
      mimeType?: string;
      textContent?: string;
      base64Content?: string;
      existingFileId?: string;
    };

    if (!body.fileName || (!body.textContent && !body.base64Content)) {
      return NextResponse.json({ error: 'Missing fileName or file content.' }, { status: 400 });
    }

    const mimeType = body.mimeType || 'application/json';
    const rawBuffer = body.base64Content
      ? Buffer.from(body.base64Content, 'base64')
      : Buffer.from(body.textContent ?? '', 'utf-8');

    const folderId = await findOrCreateAppFolder(token);

    if (body.existingFileId) {
      const patchRes = await fetch(
        `${DRIVE_UPLOAD_API}/${encodeURIComponent(body.existingFileId)}?uploadType=media&fields=id,name,mimeType,modifiedTime`,
        {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': mimeType,
          },
          body: rawBuffer,
        }
      );
      if (!patchRes.ok) {
        const errText = await patchRes.text();
        throw new Error(`Drive overwrite failed (${patchRes.status}): ${errText}`);
      }
      const file = await patchRes.json();
      return NextResponse.json({ folderId, file });
    }

    const boundary = `after_hours_${Date.now()}`;
    const metadataPart = Buffer.from(
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({
        name: body.fileName,
        parents: [folderId],
      })}\r\n--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`,
      'utf-8'
    );
    const closingPart = Buffer.from(`\r\n--${boundary}--`, 'utf-8');
    const multipartBody = Buffer.concat([metadataPart, rawBuffer, closingPart]);

    const uploadRes = await fetch(
      `${DRIVE_UPLOAD_API}?uploadType=multipart&fields=id,name,mimeType,modifiedTime`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': `multipart/related; boundary=${boundary}`,
        },
        body: multipartBody,
      }
    );
    if (!uploadRes.ok) {
      const errText = await uploadRes.text();
      throw new Error(`Drive upload failed (${uploadRes.status}): ${errText}`);
    }
    const file = await uploadRes.json();
    return NextResponse.json({ folderId, file });
  } catch (err) {
    console.error('Drive POST error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Google Drive upload failed.' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  const token = extractBearerToken(req);
  if (!token) {
    return NextResponse.json(
      { error: 'Missing Google Drive authorization token.' },
      { status: 401 }
    );
  }

  try {
    const url = new URL(req.url);
    const fileId = url.searchParams.get('fileId');
    if (!fileId) {
      return NextResponse.json({ error: 'Missing fileId parameter.' }, { status: 400 });
    }

    const delRes = await fetch(`${DRIVE_API}/${encodeURIComponent(fileId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!delRes.ok && delRes.status !== 204) {
      const errText = await delRes.text();
      throw new Error(`Drive delete failed (${delRes.status}): ${errText}`);
    }

    return NextResponse.json({ deleted: true, fileId });
  } catch (err) {
    console.error('Drive DELETE error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Google Drive delete failed.' },
      { status: 500 }
    );
  }
}
