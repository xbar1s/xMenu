import os from 'node:os';
import { defineConfig } from 'vite';

// Geliştirme önizlemesinde (tarayıcıda `npm run dev`) masaüstü köprüsü olmadığı için
// Windows kullanıcı adını sayfaya güvenli bir şekilde enjekte et. Paketlenmiş çıktıya dahil edilmez.
function devUserNamePlugin() {
  return {
    name: 'xmenu-dev-user-name',
    apply: 'serve',
    transformIndexHtml(html) {
      let name = '';
      try {
        name = String(os.userInfo().username || '').trim();
      } catch {
        name = '';
      }
      if (!name) name = String(process.env.USERNAME || '').trim();
      const safeJson = JSON.stringify(name).replace(/</g, '\\u003c');
      return html.replace(
        '</head>',
        `  <script>window.__XMENU_DEV_USER_NAME__=${safeJson};</script>\n  </head>`,
      );
    },
  };
}

export default defineConfig({
  plugins: [devUserNamePlugin()],
});
