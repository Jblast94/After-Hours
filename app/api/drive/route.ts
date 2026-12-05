import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return NextResponse.json({ error: 'Missing or invalid authorization token' }, { status: 401 });
    }
    const token = authHeader.split(' ')[1];
    const { filename, content } = await req.json();

    // Upload to Google Drive using multipart upload
    const metadata = {
      name: filename || `PersonaLive_Backup_${Date.now()}.json`,
      mimeType: 'application/json',
    };

    const form = new FormData();
    form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
    form.append('file', new Blob([JSON.stringify(content, null, 2)], { type: 'application/json' }));

    const driveRes = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`
      },
      body: form
    });

    if (!driveRes.ok) {
      const errText = await driveRes.text();
      throw new Error(`Google Drive API error: ${errText}`);
    }

    const driveData = await driveRes.json();
    return NextResponse.json({ success: true, fileId: driveData.id });
  } catch (error) {
    console.error('Drive Backup Error:', error);
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
