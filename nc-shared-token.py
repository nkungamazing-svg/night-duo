def load(path):
    with open(path, 'rb') as f:
        raw = f.read()
    crlf = b'\r\n' in raw
    return raw.decode('utf-8').replace('\r\n', '\n'), crlf


def save(path, text, crlf):
    if crlf:
        text = text.replace('\n', '\r\n')
    with open(path, 'wb') as f:
        f.write(text.encode('utf-8'))


def patch(path, pairs):
    t, crlf = load(path)
    for old, new in pairs:
        assert t.count(old) == 1, '%s: ไม่พบ anchor (%s)' % (path, old[:60])
        t = t.replace(old, new)
    save(path, t, crlf)


# ---------------- main.js ----------------
patch('main.js', [
    (
        "let notifyConfig = null;\n",
        """let notifyConfig = null;

// token ที่ติดมากับโปรแกรม (notify-shared.json) — เพื่อนใส่แค่ User ID ของตัวเอง
let sharedNotifyToken = null;
let sharedNotifyTokenLoaded = false;

function loadSharedNotifyToken() {
  if (sharedNotifyTokenLoaded) return sharedNotifyToken;
  sharedNotifyTokenLoaded = true;
  sharedNotifyToken = String(process.env.NIGHTCAMP_BOT_TOKEN || '').trim();
  if (sharedNotifyToken) return sharedNotifyToken;
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(app.getAppPath(), 'notify-shared.json'), 'utf8'));
    sharedNotifyToken = String(raw.token || '').trim();
  } catch {
    sharedNotifyToken = '';
  }
  return sharedNotifyToken;
}

function notifyTokenValue(config = loadNotifyConfig()) {
  return config.token || loadSharedNotifyToken();
}
""",
    ),
    (
        "  return { enabled: config.enabled, userId: config.userId, hasToken: Boolean(config.token) };",
        "  const sharedToken = Boolean(loadSharedNotifyToken());\n"
        "  return { enabled: config.enabled, userId: config.userId, hasToken: Boolean(config.token || sharedToken), sharedToken };",
    ),
    (
        "async function sendDiscordDM(content) {\n  const config = loadNotifyConfig();\n  if (!config.token || !config.userId) return { ok: false, message: 'ยังไม่ได้ใส่ Bot Token หรือ User ID' };\n  const headers = { Authorization: `Bot ${config.token}`, 'Content-Type': 'application/json' };",
        "async function sendDiscordDM(content) {\n  const config = loadNotifyConfig();\n  const token = notifyTokenValue(config);\n  if (!token || !config.userId) return { ok: false, message: 'ยังไม่ได้ใส่ Bot Token หรือ User ID' };\n  const headers = { Authorization: `Bot ${token}`, 'Content-Type': 'application/json' };",
    ),
    (
        "  const config = loadNotifyConfig();\n  if (!config.enabled || !config.token || !config.userId) return;\n  if (!data || data.farming || !data.autoText) return;",
        "  const config = loadNotifyConfig();\n  if (!config.enabled || !notifyTokenValue(config) || !config.userId) return;\n  if (!data || data.farming || !data.autoText) return;",
    ),
    (
        "    const config = loadNotifyConfig();\n    if (!config.token || !config.userId) {\n      return { ok: false, message: 'ต้องใส่ Bot Token และ Discord User ID แล้วกดบันทึกก่อน' };\n    }",
        "    const config = loadNotifyConfig();\n    if (!notifyTokenValue(config) || !config.userId) {\n      return { ok: false, message: 'ต้องใส่ Discord User ID แล้วกดบันทึกก่อน (token ของบอทมีอยู่ในโปรแกรมแล้ว)' };\n    }",
    ),
])

# ---------------- renderer.js ----------------
patch('renderer.js', [
    (
        """    if (config.hasToken) {
      notifyToken.placeholder = 'Bot Token ถูกบันทึกไว้แล้ว (เว้นว่างเพื่อไม่เปลี่ยน)';
      if (notifyStatus) notifyStatus.textContent = 'บันทึก token ไว้แล้วในเครื่อง (เข้ารหัสด้วยระบบของ Windows)';
    }""",
        """    if (config.sharedToken) {
      notifyToken.placeholder = 'ใช้ token ที่ติดมากับโปรแกรมนี้ (ไม่ต้องใส่)';
      notifyToken.disabled = true;
      if (notifyStatus) {
        notifyStatus.textContent = config.userId
          ? 'โปรแกรมนี้มี token ของบอทอยู่แล้ว — ใส่แค่ Discord User ID ของคุณ'
          : 'ไม่ต้องใส่ Bot Token — ใส่แค่ Discord User ID ของคุณแล้วกดบันทึก';
      }
    } else if (config.hasToken) {
      notifyToken.placeholder = 'Bot Token ถูกบันทึกไว้แล้ว (เว้นว่างเพื่อไม่เปลี่ยน)';
      if (notifyStatus) notifyStatus.textContent = 'บันทึก token ไว้แล้วในเครื่อง (เข้ารหัสด้วยระบบของ Windows)';
    }""",
    ),
    (
        """        if (!config || !config.hasToken) {
          notifyStatus.textContent = 'ยังไม่มี token — ต้องใส่ Bot Token ก่อนจึงจะส่ง DM ได้';
        } else if (config.enabled) {""",
        """        if (!config || !config.hasToken) {
          notifyStatus.textContent = 'ยังไม่มี token — ต้องใส่ Bot Token ก่อนจึงจะส่ง DM ได้';
        } else if (config.sharedToken && !config.userId) {
          notifyStatus.textContent = 'บันทึกแล้ว — ใส่ Discord User ID ของคุณเพื่อให้ DM ไปถึง';
        } else if (config.sharedToken) {
          notifyStatus.textContent = 'บันทึกแล้ว — ใช้ token ที่ติดมากับโปรแกรม ลองกด “ทดสอบส่งข้อความ” ได้เลย';
        } else if (config.enabled) {""",
    ),
])

# ---------------- package.json ----------------
patch('package.json', [
    ('      "package.json"\n    ],', '      "package.json",\n      "notify-shared.json"\n    ],'),
])

# ---------------- .gitignore ----------------
t, crlf = load('.gitignore')
if 'notify-shared.json' not in t:
    t = t.replace('dist-121/\n', 'dist-121/\nnotify-shared.json\n')
    save('.gitignore', t, crlf)

# ---------------- README.md ----------------
patch('README.md', [
    (
        '- จะส่ง DM ผ่านบอท Discord เมื่อสถานะ AUTO ไม่ใช่ “กำลังฟาร์ม” (มีปุ่ม “ทดสอบส่งข้อความ” ให้ลองได้ทันที)',
        '- จะส่ง DM ผ่านบอท Discord เมื่อสถานะ AUTO ไม่ใช่ “กำลังฟาร์ม” (มีปุ่ม “ทดสอบส่งข้อความ” ให้ลองได้ทันที)\n'
        '- ถ้าใส่ token ไว้ในไฟล์ `notify-shared.json` ก่อน build (หรือตั้ง env `NIGHTCAMP_BOT_TOKEN`) ตัวติดตั้งจะมี token ติดไปด้วย ผู้ใช้ปลายทางใส่แค่ Discord User ID ของตัวเอง',
    ),
])
print('ok')
