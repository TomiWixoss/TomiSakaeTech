import { DriveInfo, FileItem } from "@/shared/types";

const sortFilesByType = (files: FileItem[]) => {
  return [...files].sort((a, b) => {
    const isAFolder = a.mimeType === "application/vnd.google-apps.folder";
    const isBFolder = b.mimeType === "application/vnd.google-apps.folder";
    if (isAFolder && !isBFolder) return -1;
    if (!isAFolder && isBFolder) return 1;
    return 0;
  });
};

export const driveService = {
  // Lấy thông tin Drive
  async getDriveInfo(): Promise<DriveInfo> {
    const response = await fetch("/api/worlds/storage/drive/info");
    if (!response.ok) throw new Error("Failed to fetch drive info");
    return response.json();
  },

  // Lấy danh sách files
  async getFiles(folderId?: string | null): Promise<FileItem[]> {
    const url = folderId
      ? `/api/worlds/storage/drive?folderId=${folderId}`
      : "/api/worlds/storage/drive";
    const response = await fetch(url, {
      headers: { "Cache-Control": "no-cache" },
    });
    if (!response.ok) throw new Error("Failed to fetch files");
    const data = await response.json();
    return sortFilesByType(data.files || []);
  },

  // Lấy tất cả files (cho AI search)
  async getAllFiles(): Promise<FileItem[]> {
    const response = await fetch("/api/worlds/storage/drive/all");
    if (!response.ok) throw new Error("Failed to fetch all files");
    const data = await response.json();
    return data.files || [];
  },

  // Tìm kiếm files
  async searchFiles(query: string): Promise<FileItem[]> {
    const response = await fetch(
      `/api/worlds/storage/drive?q=${encodeURIComponent(query)}`
    );
    if (!response.ok) throw new Error("Failed to search files");
    const data = await response.json();
    return sortFilesByType(data.files || []);
  },

  // Tạo thư mục
  async createFolder(
    name: string,
    parentId?: string | null
  ): Promise<{ id: string; error?: string }> {
    const response = await fetch("/api/worlds/storage/drive/create-folder", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-cache",
      },
      body: JSON.stringify({ name, parentId }),
    });
    return response.json();
  },

  // Upload file với progress callback
  // Sử dụng resumable upload trực tiếp lên Google Drive - không giới hạn kích thước
  async uploadFile(
    file: File,
    parentId?: string | null,
    onProgress?: (progress: number) => void
  ): Promise<void> {
    // Bước 1: Lấy upload URL từ server
    const urlResponse = await fetch(
      "/api/worlds/storage/drive/get-upload-url",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileName: file.name,
          mimeType: file.type || "application/octet-stream",
          parentId,
        }),
      }
    );

    if (!urlResponse.ok) {
      const error = await urlResponse.json();
      throw new Error(error.error || "Không thể tạo URL upload");
    }

    const { uploadUrl } = await urlResponse.json();

    // Bước 2: Upload file trực tiếp lên Google Drive với progress
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("PUT", uploadUrl, true);
      xhr.setRequestHeader(
        "Content-Type",
        file.type || "application/octet-stream"
      );

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && onProgress) {
          const progress = Math.round((event.loaded / event.total) * 100);
          onProgress(progress);
        }
      };

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) resolve();
        else reject(new Error(`Upload failed with status ${xhr.status}`));
      };

      xhr.onerror = () => reject(new Error("Upload failed"));
      xhr.send(file);
    });
  },

  // Xóa file
  async deleteFile(fileId: string): Promise<void> {
    const response = await fetch(
      `/api/worlds/storage/drive/delete?fileId=${fileId}`,
      {
        method: "DELETE",
        headers: { "Cache-Control": "no-cache" },
      }
    );
    if (!response.ok) throw new Error("Failed to delete file");
  },

  // Download file
  async getDownloadUrl(fileId: string): Promise<string> {
    const response = await fetch(
      `/api/worlds/storage/drive/download?fileId=${fileId}`
    );
    if (!response.ok) throw new Error("Failed to get download url");
    const data = await response.json();
    return data.downloadUrl;
  },

  // Reload cache
  async reloadCache(): Promise<void> {
    const response = await fetch("/api/worlds/storage/drive/reload-cache", {
      method: "POST",
    });
    if (!response.ok) throw new Error("Failed to reload cache");
  },

  // Lấy API key cho AI search
  async getAISearchKey(): Promise<string> {
    const response = await fetch("/api/worlds/storage/drive/ai-search");
    if (!response.ok) throw new Error("Failed to get AI search key");
    const data = await response.json();
    return data.apiKey;
  },

  // Lấy danh sách files trong folder để download
  async getFolderFiles(folderId: string): Promise<FileItem[]> {
    const response = await fetch(
      `/api/worlds/storage/drive/download-folder?folderId=${folderId}`
    );
    if (!response.ok) throw new Error("Failed to get folder files");
    const data = await response.json();
    return data.files || [];
  },

  // Download file content as blob
  async downloadFileBlob(fileId: string): Promise<Blob> {
    const response = await fetch(
      `/api/worlds/storage/drive/download-folder?fileId=${fileId}`
    );
    if (!response.ok) throw new Error("Failed to download file");
    return response.blob();
  },

  // Verify password for delete
  async verifyPassword(password: string): Promise<boolean> {
    const response = await fetch("/api/worlds/storage/drive/verify-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    return response.ok;
  },

  // Preview file
  async getFilePreview(fileId: string): Promise<{
    previewType: "text" | "image" | "video" | "audio" | "pdf" | "unsupported";
    name: string;
    mimeType: string;
    size?: string;
    content?: string;
    thumbnailLink?: string;
    downloadUrl?: string;
    streamUrl?: string;
    error?: string;
  }> {
    const response = await fetch(
      `/api/worlds/storage/drive/preview?fileId=${fileId}`
    );
    if (!response.ok) {
      return {
        previewType: "unsupported",
        name: "",
        mimeType: "unknown",
        error: "Failed to load preview",
      };
    }
    return response.json();
  },
};
