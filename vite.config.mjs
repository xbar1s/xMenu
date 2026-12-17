import os from 'node:os';
import { defineConfig } from 'vite';

// Geliştirme önizlemesinde (tarayıcıda `npm run dev`) masaüstü köprüsü olmadığı için
// bilgisayar adını sayfaya güvenli bir şekilde enjekte et. Paketlenmiş çıktıya dahil edilmez.
function devMachineNamePlugin() {
  return {
    name: 'xmenu-dev-machine-name',
    apply: 'serve',
    transformIndexHtml(html) {
      const name = String(os.hostname() || process.env.COMPUTERNAME || '').trim();
      const safeJson = JSON.stringify(name).replace(/</g, '\\u003c');
      return html.replace(
        '</head>',
        `  <script>window.__XMENU_DEV_MACHINE_NAME__=${safeJson};</script>\n  </head>`,
      );
    },
  };
}

export default defineConfig({
  plugins: [devMachineNamePlugin()],
});
