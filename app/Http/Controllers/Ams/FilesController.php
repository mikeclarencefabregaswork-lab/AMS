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
        $user = ams_require_login();
        ams_require_permission('documents.manage');
        try {
            $db = ams_db();
        } catch (Throwable $exception) {
            error_log('AMS document database error: ' . $exception->getMessage());
            return ams_json_response(['ok' => false, 'error' => 'Document storage is unavailable. Check the database installation.'], 503);
        }
        $method = $request->getMethod();
        $documentId = ams_clean_string($request->query('id', $request->request->get('id')), 64);

        if (in_array($method, ['POST', 'DELETE'], true)) {
            ams_require_csrf();
        }

        $existing = null;
        if ($documentId !== null) {
            $lookup = $db->prepare('SELECT document_id, asset_id, original_name FROM ams_file_blobs WHERE document_id = ?');
            $lookup->execute([$documentId]);
            $existing = $lookup->fetch() ?: null;
        }

        $departments = ams_document_departments(ams_load_state());
        $department = $departments[$existing['asset_id'] ?? ''] ?? null;
        if ($existing !== null) {
            ams_require_department($user, $department);
        }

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
            $this->audit($db, $user, $download ? 'DOWNLOADED' : 'VIEWED', $existing, $department);
            $safeName = preg_replace('/[^A-Za-z0-9._ -]+/', '_', (string) $row['original_name']);
            return response($row['file_data'], 200, [
                'Content-Type' => $row['mime_type'],
                'Content-Length' => (string) $row['size_bytes'],
                'Content-Disposition' => ($download ? 'attachment' : 'inline') . '; filename="' . $safeName . '"',
            ]);
        }

        if ($method === 'POST') {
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
            $department = $departments[$assetId ?? ''] ?? null;
            ams_require_department($user, $department);
            if ($existing !== null) {
                return ams_json_response(['ok' => false, 'error' => 'This document ID already exists.'], 409);
            }
            $category = ams_clean_string($request->request->get('storage_category', null), 100);
            $folder = ams_clean_string($request->request->get('storage_record_folder', null), 150);
            $path = ams_clean_string($request->request->get('storage_path', null), 500) ?? 'MySQL document storage';
            $stmt = $db->prepare('INSERT INTO ams_file_blobs (document_id, asset_id, original_name, mime_type, size_bytes, file_data, storage_category, storage_record_folder, storage_path, uploaded_by, uploaded_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())');
            $userId = (string) (ams_current_user()['id'] ?? '');
            ams_bind($stmt, 'ssssibssss', $documentId, $assetId, $name, $mime, $size, $data, $category, $folder, $path, $userId);
            $db->beginTransaction();
            try {
                $stmt->execute();
                $this->audit($db, $user, 'CREATED', ['document_id' => $documentId, 'asset_id' => $assetId, 'original_name' => $name], $department);
                $db->commit();
            } catch (Throwable $exception) {
                $db->rollBack();
                throw $exception;
            }
            return ams_json_response(['ok' => true, 'id' => $documentId, 'name' => $name, 'type' => $mime, 'size' => $size]);
        }

        if ($method === 'DELETE') {
            if ($documentId === null && (string) ($request->query('all', '')) !== '1') {
                return ams_json_response(['ok' => false, 'error' => 'Document ID is required.'], 422);
            }
            if ((string) ($request->query('all', '')) === '1') {
                return ams_json_response(['ok' => false, 'error' => 'Select a document to delete.'], 422);
            }
            if ($existing !== null) {
                $db->beginTransaction();
                try {
                    $stmt = $db->prepare('DELETE FROM ams_file_blobs WHERE document_id = ?');
                    $stmt->execute([$documentId]);
                    $this->audit($db, $user, 'DELETED', $existing, $department);
                    $db->commit();
                } catch (Throwable $exception) {
                    $db->rollBack();
                    throw $exception;
                }
            }
            return ams_json_response(['ok' => true]);
        }

        return ams_json_response(['ok' => false, 'error' => 'Method not allowed.'], 405, ['Allow' => 'GET, POST, DELETE']);
    }

    private function audit(\PDO $db, array $user, string $action, array $document, ?string $department): void
    {
        $name = $document['original_name'];
        $audit = ams_record_audit($user, $action, 'Documents', ucfirst(strtolower($action)) . ' document ' . $name . '.', $document['document_id'], $department);
        ams_sync_audits($db, [$audit]);
    }
}
