/**
 * Today (roadmap P2-05): what waits for the person, each thing a row
 * that opens its screen. A thing done is gone the next time the list is
 * read. The stores' progress through the day comes with phase 4.
 */
import type { Todo } from '@compass/contracts/home';
import { IconChevronRight } from '@compass/ui';
import { headerDate } from '../app/headerDate';
import type { NextRoute } from '../app/routes';
import { routeOfTodo } from '../app/todos';
import type { Today } from '../data/useToday';
import { EmptyNote, ErrorNote, LoadingRows, Money, Row, useWords, type Words } from '../kit';

/** A row's two lines for one thing. */
function wordsOf(words: Words, todo: Todo): { title: string; detail?: string } {
  const day = (date: string) => headerDate(date, words.locale);
  switch (todo.kind) {
    case 'approve':
      return {
        title: words.t('next.todo.approve', { store: todo.storeName }),
        detail: words.t('next.todo.approve.detail', { date: day(todo.date), lines: todo.lines }),
      };
    case 'receive':
      return {
        title: words.t('next.todo.receive', { store: todo.storeName }),
        detail: words.t('next.todo.receive.detail', {
          date: day(todo.runDate),
          lines: todo.lines,
        }),
      };
    case 'purchase':
      return {
        title: words.t('next.todo.purchase', { date: day(todo.runDate) }),
        detail: words.t(`next.todo.purchase.${todo.status}`),
      };
    case 'buy':
      return {
        title: words.t('next.todo.buy'),
        detail: words.t('next.todo.buy.detail', { orders: todo.orders, stores: todo.stores }),
      };
    case 'dayclose':
      return {
        title: words.t('next.todo.dayclose', { store: todo.storeName }),
        detail: day(todo.date),
      };
    case 'enroll':
      return {
        title: words.t('next.todo.enroll', { store: todo.storeName }),
        detail: words.t('next.todo.enroll.detail', { people: todo.people }),
      };
  }
}

const keyOf = (todo: Todo): string =>
  [
    todo.kind,
    'storeId' in todo ? todo.storeId : '',
    'runId' in todo ? todo.runId : '',
    'date' in todo ? todo.date : '',
  ].join(' ');

export function TodayPage({ today, onGo }: { today: Today; onGo(route: NextRoute): void }) {
  const words = useWords();
  if (!today.loaded) {
    return today.failed ? (
      <ErrorNote onRetry={today.retry} />
    ) : (
      <LoadingRows rows={4} onRetry={today.retry} />
    );
  }
  if (today.todos.length === 0) {
    return (
      <div data-testid="next-today" data-count={0}>
        <EmptyNote
          title={words.t('next.today.empty.title')}
          body={words.t('next.today.empty.body')}
        />
      </div>
    );
  }
  return (
    <div data-testid="next-today" data-count={today.todos.length}>
      <h2 className="px-page pb-1 pt-4 text-title text-[var(--c-fg)]">
        {words.t('next.today.count', { n: today.todos.length })}
      </h2>
      <ul>
        {today.todos.map((todo) => {
          const { title, detail } = wordsOf(words, todo);
          const amount = 'estimate' in todo ? todo.estimate : null;
          return (
            <li key={keyOf(todo)}>
              <Row
                testId={`next-todo-${todo.kind}`}
                title={title}
                detail={detail}
                end={
                  <>
                    {amount !== null ? <Money amount={amount} size="body" /> : null}
                    <IconChevronRight size={18} className="text-[var(--c-fg-muted)]" />
                  </>
                }
                onClick={() => onGo(routeOfTodo(todo))}
              />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
