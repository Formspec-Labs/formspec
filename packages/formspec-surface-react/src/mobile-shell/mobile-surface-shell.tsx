/** @filedesc Gives the dock and sibling form content the same mobile clearance. */
import type { CSSProperties, ReactNode } from 'react';
import { MobileBottomDock, type MobileBottomDockProps } from './mobile-bottom-dock.js';

export interface MobileSurfaceShellProps {
  children: ReactNode;
  dock?: MobileBottomDockProps;
  /** Override the 64px dock height with a CSS length (clamped to a 64px minimum). The safe-area inset is added separately. */
  dockHeight?: string;
  className?: string;
}

/** Wrap both the form (including any ChangeSlip) and its dock in this shell. */
export function MobileSurfaceShell({ children, dock, dockHeight, className = '' }: MobileSurfaceShellProps) {
  const style = dock && dockHeight ? { '--fs-surface-dock-size': dockHeight } as CSSProperties : undefined;
  return (
    <div className={`fs-surface-primitive fs-surface-mobile-shell ${className}`}
      data-has-dock={dock ? 'true' : undefined} style={style}>
      {children}
      {dock && <MobileBottomDock {...dock} />}
    </div>
  );
}
