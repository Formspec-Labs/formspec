/** @filedesc Lets a sheet row dismiss its containing sheet before moving focus. */
import { createContext, useContext } from 'react';

export type SheetDismiss = (afterClose?: () => void) => void;
export const SheetDismissContext = createContext<SheetDismiss | null>(null);

const runSelection: SheetDismiss = (select) => select?.();

/** Run a selection after the containing sheet closes and restores focus.
 * Outside a sheet, run the selection immediately.
 */
export function useSheetSelection(): SheetDismiss {
  return useContext(SheetDismissContext) ?? runSelection;
}
