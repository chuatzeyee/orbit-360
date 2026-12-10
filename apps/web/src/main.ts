import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';

// A static host sends no header that forbids framing, and a policy written in
// the page cannot. Inside another page's frame nothing is drawn, so no press
// meant for that page can land on Orbit.
if (window.top === window.self) {
  bootstrapApplication(App, appConfig).catch((err) => console.error(err));
} else {
  document.body.textContent = 'Orbit does not open inside another page';
}
