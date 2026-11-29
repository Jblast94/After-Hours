import { NextRequest, NextResponse } from 'next/server';

const FOLDER_NAME = 'After Hours RPG';
const DRIVE_FILES_URL = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_URL = 'https://www.googleapis.com/upload/drive/v3/files';

function getBearerHeader(req: NextRequest): string | null {
  const auth = req.headers.get('Authorization');
  if (!auth || !auth.startsWith('Bearer ')) return null;
  return auth;
}

async function ensureAppFolder(authHeader: string): Promise<string> {
  const query = encodeURIComponent(
    `name='${FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`
  );
  const searchRes = await fetch(
    `${DRIVE_FILES_URL}?q=${query}&fields=files(id,name)&spaces=drive`,
    {
      headers: { Authorization: authHeader },
    }
  );
  if (!searchRes.ok) {
    const errText = await searchRes.text();
    throw new Error(`Google Drive search failed (${searchRes.status}): ${errText}`);
  }
  const searchData = (await searchRes.json()) as { files?: Array<{ id: string; name: string }> };
  if (searchData.files && searchData.files.length > 0) {
    return searchData.files[0].id;
  }

  const createRes = await fetch(DRIVE_FILES_URL, {
    method: 'POST',
    headers: {
      Authorization: authHeader,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: FOLDER_NAME,
      mimeType: 'application/vnd.google-apps.folder',
    }),
  });
  if (!createRes.ok) {
    const errText = await createRes.text();
    throw new Error(`Could not create Drive backup folder (${createRes.status}): ${errText}`);
  }
  const folder = (await createRes.json()) as { id: string };
  return folder.id;
}

/** GET: List files in "After Hours RPG" folder, or download a specific file (?fileId=...) */
export async function GET(req: NextRequest) {
  const authHeader = getBearerHeader(req);
  if (!authHeader) {
    return NextResponse.json({ error: 'Google Drive authorization required.' }, { status: 401 });
  }

  try {
    const fileId = req.nextUrl.searchParams.get('fileId');
    if (fileId) {
      const metaRes = await fetch(
        `${DRIVE_FILES_URL}/${encodeURIComponent(fileId)}?fields=id,name,mimeType`,
        { headers: { Authorization: authHeader } }
      );
      if (!metaRes.ok) {
        return NextResponse.json({ error: 'Drive file not found.' }, { status: metaRes.status });
      }
      const meta = (await metaRes.json()) as { id: string; name: string; mimeType: string };
      const contentRes = await fetch(
        `${DRIVE_FILES_URL}/${encodeURIComponent(fileId)}?alt=media`,
        { headers: { Authorization: authHeader } }
      );
      if (!contentRes.ok) {
        return NextResponse.json(
          { error: 'Failed to download Drive file.' },
          { status: contentRes.status }
        );
      }
      const arrayBuf = await contentRes.arrayBuffer();
      const base64 = Buffer.from(arrayBuf).toString('base64');
      return NextResponse.json({
        id: meta.id,
        name: meta.name,
        mimeType: meta.mimeType,
        base64,
      });
    }

    const folderId = await ensureAppFolder(authHeader);
    const q = encodeURIComponent(`'${folderId}' in parents and trashed=false`);
    const listRes = await fetch(
      `${DRIVE_FILES_URL}?q=${q}&orderBy=modifiedTime desc&fields=files(id,name,mimeType,modifiedTime,size)`,
      { headers: { Authorization: authHeader } }
    );
    if (!listRes.ok) {
      const errText = await listRes.text();
      return NextResponse.json(
        { error: `Failed to list Drive backups: ${errText}` },
        { status: listRes.status }
      );
    }
    const listData = (await listRes.json()) as { files?: unknown[] };
    return NextResponse.json({
      folderId,
      files: listData.files ?? [],
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Google Drive request failed.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

interface DriveUploadBody {
  fileName: string;
  mimeType: string;
  base64Content: string;
  overwriteFileId?: string;
}

/** POST: Create or overwrite (after explicit client confirmation) a backup file in Google Drive */
export async function POST(req: NextRequest) {
  const authHeader = getBearerHeader(req);
  if (!authHeader) {
    return NextResponse.json({ error: 'Google Drive authorization required.' }, { status: 401 });
  }

  try {
    const body = (await req.json()) as DriveUploadBody;
    if (!body.fileName || !body.mimeType || !body.base64Content) {
      return NextResponse.json({ error: 'Missing file upload fields.' }, { status: 400 });
    }

    const folderId = await ensureAppFolder(authHeader);
    const boundary = `after_hours_${Date.now()}`;
    const metadata: Record<string, unknown> = {
      name: body.fileName.slice(0, 140),
      mimeType: body.mimeType,
    };
    if (!body.overwriteFileId) {
      metadata.parents = [folderId];
    }

    const fileBuffer = Buffer.from(body.base64Content, 'base64');
    const pre = Buffer.from(
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(
        metadata
      )}\r\n--${boundary}\r\nContent-Type: ${body.mimeType}\r\n\r\n`,
      'utf8'
    );
    const post = Buffer.from(`\r\n--${boundary}--`, 'utf8');
    const multipartBody = Buffer.concat([pre, fileBuffer, post]);

    const endpoint = body.overwriteFileId
      ? `${DRIVE_UPLOAD_URL}/${encodeURIComponent(body.overwriteFileId)}?uploadType=multipart&fields=id,name,mimeType,modifiedTime,size`
      : `${DRIVE_UPLOAD_URL}?uploadType=multipart&fields=id,name,mimeType,modifiedTime,size`;

    const uploadRes = await fetch(endpoint, {
      method: body.overwriteFileId ? 'PATCH' : 'POST',
      headers: {
        Authorization: authHeader,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    });

    if (!uploadRes.ok) {
      const errText = await uploadRes.text();
      return NextResponse.json(
        { error: `Google Drive upload failed: ${errText}` },
        { status: uploadRes.status }
      );
    }

    const saved = await uploadRes.json();
    return NextResponse.json({ folderId, file: saved });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Google Drive upload error.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/** DELETE: Delete a user-confirmed backup file from Google Drive */
export async function DELETE(req: NextRequest) {
  const authHeader = getBearerHeader(req);
  if (!authHeader) {
    return NextResponse.json({ error: 'Google Drive authorization required.' }, { status: 401 });
  }

  const fileId = req.nextUrl.searchParams.get('fileId');
  if (!fileId) {
    return NextResponse.json({ error: 'Missing fileId parameter.' }, { status: 400 });
  }

  try {
    const delRes = await fetch(`${DRIVE_FILES_URL}/${encodeURIComponent(fileId)}`, {
      method: 'DELETE',
      headers: { Authorization: authHeader },
    });
    if (!delRes.ok && delRes.status !== 204) {
      const errText = await delRes.text();
      return NextResponse.json(
        { error: `Failed to delete Drive file: ${errText}` },
        { status: delRes.status }
      );
    }
    return NextResponse.json({ deleted: true, fileId });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Google Drive delete error.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
