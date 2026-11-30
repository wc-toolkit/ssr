import { Component, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';

@Component({
  selector: 'app-home',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    <h1>Home from Analog</h1>
    <acme-counter start="3"></acme-counter>
  `,
})
export default class Home {}
