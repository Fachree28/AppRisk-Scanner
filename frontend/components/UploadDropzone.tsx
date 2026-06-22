'use client';

import React, { useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { apiClient } from '@/lib/api';
import { useAuth } from '@/lib/auth';

interface UploadDropzoneProps {
  onUploadStart?: (filename: string) => void;
}

export function UploadDropzone({ onUploadStart }: UploadDropzoneProps) {
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const { token } = useAuth();

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    
    const files = e.dataTransfer.files;
    if (files.length > 0) {
      await handleFile(files[0]);
    }
  };

  const handleFile = async (file: File) => {
    setLoading(true);
    try {
      onUploadStart?.(file.name);
      const scan = await apiClient.uploadFile(file, token || undefined);
      router.push(`/scan/preview/${scan.id}`);
    } catch (err) {
      console.error('Upload failed:', err);
      alert('Upload failed: ' + String(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      className={`border-2 border-dashed rounded-lg p-12 text-center transition cursor-pointer ${
        dragging
          ? 'border-emerald-500 bg-emerald-500/10'
          : 'border-slate-700 hover:border-emerald-500 hover:bg-emerald-500/5'
      }`}
      onClick={() => fileInputRef.current?.click()}
    >
      <div className="text-6xl mb-4">📁</div>
      <p className="text-xl font-semibold text-slate-300 mb-2">
        Drag and drop your file here
      </p>
      <p className="text-slate-400 mb-4">or click to select</p>
      <p className="text-sm text-slate-500">
        Supported: EXE, DLL, ZIP, APK, RAR, and more
      </p>

      <input
        ref={fileInputRef}
        type="file"
        hidden
        onChange={(e) => {
          if (e.target.files?.[0]) {
            handleFile(e.target.files[0]);
          }
        }}
      />

      {loading && <p className="text-emerald-500 mt-4">Uploading...</p>}
    </div>
  );
}
