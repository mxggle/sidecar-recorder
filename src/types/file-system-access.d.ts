type SidecarWellKnownDirectory =
  | "desktop"
  | "documents"
  | "downloads"
  | "music"
  | "pictures"
  | "videos";

type SidecarFileSystemPermissionMode = "read" | "readwrite";

type SidecarFileSystemPermissionDescriptor = {
  mode?: SidecarFileSystemPermissionMode;
};

type SidecarDirectoryPickerOptions = {
  id?: string;
  mode?: SidecarFileSystemPermissionMode;
  startIn?: SidecarWellKnownDirectory | FileSystemHandle;
};

interface FileSystemDirectoryHandle {
  queryPermission(
    descriptor?: SidecarFileSystemPermissionDescriptor,
  ): Promise<PermissionState>;
  requestPermission(
    descriptor?: SidecarFileSystemPermissionDescriptor,
  ): Promise<PermissionState>;
}

interface Window {
  showDirectoryPicker(
    options?: SidecarDirectoryPickerOptions,
  ): Promise<FileSystemDirectoryHandle>;
}
