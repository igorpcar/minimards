import { speakEnglish } from '../../services/speech';
import { el } from '../../utils/dom';
import { iconVolume } from '../icons';

export interface AudioButtonOptions {
  label: string;
  title?: string;
  compact?: boolean;
}

export function createAudioButton(text: string, options: AudioButtonOptions): HTMLButtonElement {
  const { label, title = label, compact = false } = options;

  const btn = el(
    'button',
    {
      className: compact ? 'icon-btn icon-btn--xs' : 'icon-btn',
      attrs: {
        type: 'button',
        'aria-label': label,
        title,
      },
      on: {
        click: (event) => {
          event.stopPropagation();
          speakEnglish(text, {
            onStart: () => btn.classList.add('is-speaking'),
            onEnd: () => btn.classList.remove('is-speaking'),
          });
        },
      },
    },
    iconVolume(compact ? 13 : 15),
  );

  return btn;
}
