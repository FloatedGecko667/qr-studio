export type NoticeKind = 'ok' | 'warn' | 'error';

/** A short-lived notice under the output buttons. */
export class Flash {
  message = $state('');
  kind = $state<NoticeKind>('ok');

  show(message: string, kind: NoticeKind = 'ok'): void {
    this.message = message;
    this.kind = kind;
    setTimeout(() => {
      if (this.message === message) this.message = '';
    }, 2500);
  }
}
