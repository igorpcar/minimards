import { el } from '../../utils/dom';
import { iconChevronLeft, iconChevronRight } from '../icons';

export interface PaginationRenderOptions {
  page: number;
  totalPages: number;
  hideOnSinglePage?: boolean;
  onPageChange: (nextPage: number) => void;
}

export function renderPaginationControls(
  container: HTMLElement,
  options: PaginationRenderOptions,
): void {
  const { page, totalPages, hideOnSinglePage = false, onPageChange } = options;

  container.replaceChildren();

  if (hideOnSinglePage && totalPages <= 1) {
    container.hidden = true;
    return;
  }

  const prevBtn = el(
    'button',
    {
      className: 'pagination__btn',
      attrs: {
        type: 'button',
        disabled: page <= 1,
        'aria-label': 'Página anterior',
        title: 'Página anterior',
      },
      on: {
        click: () => {
          if (page > 1) onPageChange(page - 1);
        },
      },
    },
    iconChevronLeft(15),
  );

  const nextBtn = el(
    'button',
    {
      className: 'pagination__btn',
      attrs: {
        type: 'button',
        disabled: page >= totalPages,
        'aria-label': 'Próxima página',
        title: 'Próxima página',
      },
      on: {
        click: () => {
          if (page < totalPages) onPageChange(page + 1);
        },
      },
    },
    iconChevronRight(15),
  );

  container.hidden = false;
  container.append(
    prevBtn,
    el('span', {
      className: 'pagination__info',
      text: `${page} / ${totalPages}`,
    }),
    nextBtn,
  );
}
