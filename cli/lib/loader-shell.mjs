/**
 * Generates the lightweight SillyTavern `first_mes` HTML loader shell.
 * Designed for Tavern Helper (JS-Slash-Runner) iframe rendering:
 * loads the hosted Galgame SPA from `appUrl` and shows a clean Japanese pastel
 * diagnostic card if Tavern Helper is not installed/enabled or the remote host is unreachable.
 */
export function generateLoaderShell({ title, subtitle, appUrl, packUrl }) {
  const safeTitle = escapeHtml(title || 'Galgame Edition');
  const safeSubtitle = escapeHtml(subtitle || '视觉小说交互模式');
  const safeAppUrl = appUrl.replace(/'/g, "\\'");
  const safePackHint = escapeHtml(packUrl || '');

  return `\`\`\`html
<body>
<div id="ctg-loader-root" style="min-height:420px;display:flex;align-items:center;justify-content:center;padding:28px;background:linear-gradient(135deg,#f3f8ff 0%,#fff7fb 52%,#f6fbf8 100%);font-family:'Noto Sans SC','PingFang SC','Microsoft YaHei',sans-serif;color:#2b3a4e;box-sizing:border-box;">
  <div style="width:100%;max-width:560px;background:rgba(255,255,255,0.92);border:1px solid rgba(147,197,253,0.7);border-radius:20px;padding:28px 30px;box-shadow:0 16px 40px rgba(71,103,145,0.10);">
    <div style="display:inline-block;padding:4px 12px;border-radius:999px;background:#eef6ff;border:1px solid #bfdbfe;color:#3b76b8;font-size:12px;font-weight:600;letter-spacing:0.06em;">GALGAME ENGINE LOADER</div>
    <h2 style="margin:12px 0 4px;font-size:22px;font-weight:700;color:#243447;">${safeTitle}</h2>
    <p style="margin:0 0 18px;font-size:13px;color:#64748b;">${safeSubtitle}</p>
    <div id="ctg-status" style="padding:14px 16px;border-radius:12px;background:#f8fbff;border:1px solid #dbeafe;font-size:13px;line-height:1.7;color:#334155;">
      正在连接远程游戏引擎，请稍候……<br/>
      <span style="font-size:12px;color:#64748b;">目标地址：${escapeHtml(appUrl)}</span>
    </div>
    <div id="ctg-help" style="display:none;margin-top:14px;padding:14px 16px;border-radius:12px;background:#fff7f8;border:1px solid #fecdd3;font-size:12.5px;line-height:1.75;color:#7f1d1d;">
      <strong>未能自动加载游戏界面，请逐项检查：</strong>
      <ol style="margin:6px 0 0 18px;padding:0;">
        <li>已安装最新版 <strong>酒馆助手（JS-Slash-Runner / Tavern Helper）</strong> 并开启前端代码块渲染。</li>
        <li>当前网络可访问远程托管地址，且服务器已配置允许跨域（<code>Access-Control-Allow-Origin: *</code>）。</li>
        <li>打开浏览器 F12 控制台查看具体报错（如 404 / 500 / CORS 拦截）。</li>
        ${safePackHint ? `<li>独立资源包地址：<code>${safePackHint}</code></li>` : ''}
      </ol>
    </div>
  </div>
</div>
<script>
(function () {
  var appUrl = '${safeAppUrl}';
  var timer = setTimeout(function () {
    var help = document.getElementById('ctg-help');
    if (help) help.style.display = 'block';
  }, 4500);

  function showErr(msg) {
    clearTimeout(timer);
    var st = document.getElementById('ctg-status');
    var help = document.getElementById('ctg-help');
    if (st) st.innerHTML = '加载失败：' + msg;
    if (help) help.style.display = 'block';
  }

  try {
    if (typeof $ === 'function') {
      $('body').load(appUrl, function (_res, status, xhr) {
        if (status === 'error') {
          showErr((xhr && xhr.status ? ('HTTP ' + xhr.status + ' ') : '') + (xhr && xhr.statusText || '网络或跨域受阻'));
        } else {
          clearTimeout(timer);
        }
      });
    } else {
      fetch(appUrl, { mode: 'cors' })
        .then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.text();
        })
        .then(function (html) {
          clearTimeout(timer);
          document.open();
          document.write(html);
          document.close();
        })
        .catch(function (e) {
          showErr(e && e.message ? e.message : String(e));
        });
    }
  } catch (e) {
    showErr(e && e.message ? e.message : String(e));
  }
})();
</script>
</body>
\`\`\``;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
