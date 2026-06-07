declare module "lucide-react" {
  import type { FC, SVGProps } from "react";

  export type IconProps = SVGProps<SVGSVGElement> & {
    size?: number | string;
  };

  export const Download: FC<IconProps>;
  export const FolderCheck: FC<IconProps>;
  export const FolderOpen: FC<IconProps>;
  export const Link2Off: FC<IconProps>;
  export const Mic: FC<IconProps>;
  export const MicOff: FC<IconProps>;
  export const RefreshCw: FC<IconProps>;
  export const Save: FC<IconProps>;
  export const Square: FC<IconProps>;
  export const Trash2: FC<IconProps>;
}
