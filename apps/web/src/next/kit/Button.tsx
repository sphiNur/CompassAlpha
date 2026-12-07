/**
 * The button of the new interface (roadmap P2-04): the shared Button,
 * with what it already does (one tap while it works, the reason when it
 * cannot be tapped), in the new sizes: words at 16 px, 44 px tall, or 52
 * for the main action of a screen.
 */
import { Button as Base, cn, type ButtonProps as BaseProps } from '@compass/ui';

export interface ButtonProps extends Omit<BaseProps, 'size'> {
  /** `action`: the main button of a screen, 52 px. */
  size?: 'tap' | 'action';
}

export function Button({ size = 'tap', className, ...rest }: ButtonProps) {
  return (
    <Base
      {...rest}
      size="md"
      className={cn('text-body', size === 'action' ? 'h-action' : 'h-tap', className)}
    />
  );
}
