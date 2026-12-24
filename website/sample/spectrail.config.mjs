// The todo app from examples/basic with more in it. The website's screenshots come from here.
import { defineConfig, preset } from 'spectrail';

export default defineConfig({
  title: 'Todo app specs',
  repo: { url: 'https://github.com/goodniceweb/spectrail', ref: 'main' },
  plugins: preset({ pen: false }),
});
