<?php

declare(strict_types=1);

namespace App\Http\Controllers\Ams;

use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Symfony\Component\HttpFoundation\Response;
use Throwable;
use finfo;

final class FilesController
{
    public function __invoke(Request $request): Response
    {
        ams_require_login();
        ams_require_permission('documents.manage');
        try {
            $db = ams_db();
        } catch (Throwable $exception) {
            error_log('AMS document database error: ' . $exception->getMessage());
            return ams_json_response(['ok' => false, 'error' => 'Document storage is unavailable. Check the database installation.'], 503);
        }
        $method = $request->getMethod();
        $documentId = ams_clean_string($request->query('id', $request->request->get('id')), 64);

        if ($method === 'GET') {
            if ($documentId === null) {
                return ams_json_response(['ok' => false, 'error' => 'Document ID is required.'], 422);
            }
            $stmt = $db->prepare('SELECT original_name, mime_type, size_bytes, file_data FROM ams_file_blobs WHERE document_id = ? LIMIT 1');
            ams_bind($stmt, 's', $documentId);
            $stmt->execute();
            $row = $stmt->fetch();
            if (!$row) {
                return ams_json_response(['ok' => false, 'error' => 'Document not found.'], 404);
            }
            $download = (string) ($request->query('download', '')) === '1';
            $safeName = preg_replace('/[^A-Za-z0-9._ -]+/', '_', (string) $row['original_name']);
            return response($row['file_data'], 200, [
                'Content-Type' => $row['mime_type'],
                'Content-Length' => (string) $row['size_bytes'],
                'Content-Disposition' => ($download ? 'attachment' : 'inline') . '; filename="' . $safeName . '"',
            ]);
        }

        if ($method === 'POST') {
            ams_require_csrf();
            $file = $request->file('file');
            if ($documentId === null || !$file instanceof UploadedFile) {
                return ams_json_response(['ok' => false, 'error' => 'Document ID and file are required.'], 422);
            }
            if (!$file->isValid()) {
                return ams_json_response(['ok' => false, 'error' => 'The upload did not complete successfully.'], 422);
            }
            $size = $file->getSize();
            if ($size < 1 || $size > AMS_MAX_UPLOAD_BYTES) {
                return ams_json_response(['ok' => false, 'error' => 'Files must be 5 MB or smaller.'], 422);
            }
            $tmp = $file->getPathname();
            $finfo = new finfo(FILEINFO_MIME_TYPE);
            $mime = (string) $finfo->file($tmp);
            $allowed = ['application/pdf', 'image/png', 'image/jpeg', 'text/plain'];
            if (!in_array($mime, $allowed, true)) {
                return ams_json_response(['ok' => false, 'error' => 'Use a PDF, PNG, JPG, or text file.'], 422);
            }
            $data = file_get_contents($tmp);
            if ($data === false) {
                return ams_json_response(['ok' => false, 'error' => 'The uploaded file could not be read.'], 500);
            }
            $name = ams_clean_string($file->getClientOriginalName(), 255) ?? 'document';
            $assetId = ams_clean_string($request->request->get('asset_id', null), 64);
            $category = ams_clean_string($request->request->get('storage_category', null), 100);
            $folder = ams_clean_string($request->request->get('storage_record_folder', null), 150);
            $path = ams_clean_string($request->request->get('storage_path', null), 500) ?? 'MySQL document storage';
            $stmt = $db->prepare('INSERT INTO ams_file_blobs (document_id, asset_id, original_name, mime_type, size_bytes, file_data, storage_category, storage_record_folder, storage_path, uploaded_by, uploaded_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW()) ON DUPLICATE KEY UPDATE asset_id = VALUES(asset_id), original_name = VALUES(original_name), mime_type = VALUES(mime_type), size_bytes = VALUES(size_bytes), file_data = VALUES(file_data), storage_category = VALUES(storage_category), storage_record_folder = VALUES(storage_record_folder), storage_path = VALUES(storage_path), uploaded_by = VALUES(uploaded_by), uploaded_at = NOW()');
            $userId = (string) (ams_current_user()['id'] ?? '');
            ams_bind($stmt, 'ssssibssss', $documentId, $assetId, $name, $mime, $size, $data, $category, $folder, $path, $userId);
            $stmt->execute();
            return ams_json_response(['ok' => true, 'id' => $documentId, 'name' => $name, 'type' => $mime, 'size' => $size]);
        }

        if ($method === 'DELETE') {
            ams_require_csrf();
            if ($documentId === null && (string) ($request->query('all', '')) !== '1') {
                return ams_json_response(['ok' => false, 'error' => 'Document ID is required.'], 422);
            }
            if ((string) ($request->query('all', '')) === '1') {
                $db->query('DELETE FROM ams_file_blobs');
            } else {
                $stmt = $db->prepare('DELETE FROM ams_file_blobs WHERE document_id = ?');
                ams_bind($stmt, 's', $documentId);
                $stmt->execute();
            }
            return ams_json_response(['ok' => true]);
        }

        return ams_json_response(['ok' => false, 'error' => 'Method not allowed.'], 405, ['Allow' => 'GET, POST, DELETE']);
    }
}
