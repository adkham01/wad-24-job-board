import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

/** Not-found and no-access pages. */
@Component({
  imports: [RouterLink],
  template: `
    <h1>{{ heading() }}</h1>
    <p>{{ text() }}</p>
    <p><a routerLink="/">Back to jobs</a></p>
  `,
})
export class Message {
  readonly heading = input('Page not found');
  readonly text = input('There is nothing at this address.');
}
