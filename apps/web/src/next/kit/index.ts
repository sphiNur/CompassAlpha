/**
 * The components of the new interface (roadmap P2-04, design 06 §7).
 * What `@compass/ui` already has (Button, Sheet, Segmented, Avatar, the
 * decimal field) is used from there; these are the ones that are new.
 */
export { Button, type ButtonProps } from './Button';
export { Choices, type Choice, type ChoicesProps } from './Choices';
export { Money, Qty, type NumberProps } from './Money';
export { moneyText, qtyText } from './number';
export { Row, type RowProps } from './Row';
export { Section } from './Section';
export { QtyStepper, type QtyStepperProps } from './QtyStepper';
export { Flag, type FlagProps, type FlagTone } from './Flag';
export { SyncChip, type SyncChipProps } from './SyncChip';
export { EmptyNote, ErrorNote, LoadingRows, OfflineNote, SLOW_AFTER_MS } from './states';
export { WordsIn, useWords, type Words } from './words';
