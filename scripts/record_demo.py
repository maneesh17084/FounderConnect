"""Record the FounderConnect walkthrough video from the real running app.

Captions and a visible cursor are injected into the page (Playwright's recorder
does not draw the mouse). Output: a .webm in OUT_DIR, converted later to mp4.
"""
import re
import sys
import time

from playwright.sync_api import expect, sync_playwright

OUT_DIR, RESUME = sys.argv[1], sys.argv[2]
BASE = "http://127.0.0.1:8000"
W, H = 1280, 720

OVERLAY = r"""
(() => {
  const css = `
    /* recording only: headless Chrome repaints backdrop blur on every cursor step, which slows capture; over the smooth background the cards look the same without it */
    .glass,.card,aside.glass{-webkit-backdrop-filter:none!important;backdrop-filter:none!important}
    #fc-cursor{position:fixed;z-index:2147483647;width:22px;height:22px;margin:-3px 0 0 -3px;pointer-events:none;
      transition:transform .08s ease-out;filter:drop-shadow(0 1px 2px rgba(0,0,0,.35))}
    #fc-cursor.down{transform:scale(.82)}
    #fc-ripple{position:fixed;z-index:2147483646;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;
      background:rgba(14,118,106,.35);pointer-events:none;opacity:0}
    #fc-ripple.go{animation:fcr .45s ease-out}
    @keyframes fcr{from{opacity:1;transform:scale(.3)}to{opacity:0;transform:scale(1.6)}}
    #fc-cap{position:fixed;z-index:2147483645;left:50%;bottom:22px;transform:translateX(-50%);max-width:80%;
      background:rgba(15,23,42,.88);color:#fff;font:600 17px/1.35 Inter,system-ui,sans-serif;padding:10px 18px;
      border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,.25);pointer-events:none;transition:opacity .25s;text-align:center}
    #fc-cap small{display:block;font-weight:400;font-size:13px;opacity:.8;margin-top:2px}
    #fc-cap.hide{opacity:0}`;
  const ensure = () => {
    if (document.getElementById('fc-cursor') || !document.body) return;
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    const c = document.createElement('div'); c.id = 'fc-cursor';
    c.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M3 2l7.5 19 2.6-7.9L21 10.6z" fill="#111827" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    const r = document.createElement('div'); r.id = 'fc-ripple';
    const cap = document.createElement('div'); cap.id = 'fc-cap'; cap.className = 'hide';
    document.body.append(c, r, cap);
    const pos = JSON.parse(sessionStorage.getItem('fc-pos') || '[640,360]');
    c.style.left = pos[0] + 'px'; c.style.top = pos[1] + 'px';
    const txt = sessionStorage.getItem('fc-cap');
    if (txt) { cap.innerHTML = txt; cap.className = ''; }
  };
  window.__fcCaption = (html) => {
    ensure(); sessionStorage.setItem('fc-cap', html || '');
    const cap = document.getElementById('fc-cap');
    if (!html) { cap.className = 'hide'; return; }
    cap.className = 'hide'; setTimeout(() => { cap.innerHTML = html; cap.className = ''; }, 150);
  };
  document.addEventListener('mousemove', (e) => {
    ensure(); const c = document.getElementById('fc-cursor');
    c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px';
    sessionStorage.setItem('fc-pos', JSON.stringify([e.clientX, e.clientY]));
  }, true);
  document.addEventListener('mousedown', (e) => {
    ensure(); document.getElementById('fc-cursor').classList.add('down');
    const r = document.getElementById('fc-ripple'); r.style.left = e.clientX + 'px'; r.style.top = e.clientY + 'px';
    r.classList.remove('go'); void r.offsetWidth; r.classList.add('go');
  }, true);
  document.addEventListener('mouseup', () => document.getElementById('fc-cursor')?.classList.remove('down'), true);
  new MutationObserver(ensure).observe(document.documentElement, { childList: true, subtree: true });
  if (document.readyState !== 'loading') ensure(); else document.addEventListener('DOMContentLoaded', ensure);
})();
"""

with sync_playwright() as p:
    browser = p.chromium.launch()
    ctx = browser.new_context(viewport={"width": W, "height": H}, device_scale_factor=1,
                              record_video_dir=OUT_DIR, record_video_size={"width": W, "height": H})
    ctx.add_init_script(OVERLAY)
    pg = ctx.new_page()
    mouse = {"x": 640, "y": 360}

    def pause(s):
        pg.wait_for_timeout(int(s * 1000))

    def caption(title, sub=""):
        pg.evaluate("h => window.__fcCaption(h)", f"{title}<small>{sub}</small>" if sub else title)

    def move_to(loc, steps=22):
        loc.scroll_into_view_if_needed()
        box = loc.bounding_box()
        x, y = box["x"] + box["width"] / 2, box["y"] + min(box["height"] / 2, 18)
        pg.mouse.move(x, y, steps=steps)
        mouse.update(x=x, y=y)
        pause(0.15)

    def click(loc, wait=0.5):
        move_to(loc)
        loc.click()
        pause(wait)

    def type_into(loc, text, enter=False):
        click(loc, 0.2)
        loc.press_sequentially(text, delay=55)
        if enter:
            loc.press("Enter")
        pause(0.3)

    def pick(name, option):
        """Open one of the app's dropdowns (role=combobox) and choose an option, visibly."""
        click(pg.get_by_role("combobox", name=name), 0.7)
        click(pg.get_by_role("option", name=re.compile("^" + re.escape(option))), 0.5)

    def smooth_scroll(dy, ms=900):
        pg.evaluate("([dy, ms]) => window.scrollBy({top: dy, behavior: 'smooth'})", [dy, ms])
        pause(ms / 1000 + 0.2)

    t0 = time.time()
    # --- Landing
    pg.goto(BASE); pg.wait_for_load_state("networkidle")
    pg.mouse.move(640, 360)
    caption("FounderConnect", "Find the Indian startup founders you have the most in common with, and write to them")
    pause(3.2)
    click(pg.get_by_role("button", name="Upload my CV"), 0.8)

    # --- 1. Upload CV
    caption("1 · Upload your CV", "PDF or DOCX, parsed in seconds")
    pause(1.2)
    pg.set_input_files("input[type=file]", RESUME)
    expect(pg.get_by_text("Your professional profile")).to_be_visible(timeout=20000)
    caption("We read your CV, and you fix anything we got wrong", "Education, experience, projects and skills, all editable")
    pause(1.5)
    smooth_scroll(260)
    pause(0.8)
    hometown = pg.get_by_label("Where did you grow up?")
    move_to(hometown)
    caption("Add what a CV leaves out", "Where you grew up, your school, what you do outside work")
    type_into(hometown, "Chennai")
    acts = pg.get_by_placeholder("e.g. Chess, Running")
    type_into(acts, "Chess", enter=True)
    type_into(acts, "Running", enter=True)
    pause(0.6)
    click(pg.get_by_role("button", name="Confirm profile"), 0.8)

    # --- 2. Preferences
    expect(pg.get_by_text("What are you looking for?")).to_be_visible()
    caption("2 · Tell us what you are looking for", "Role, industries, cities and stage")
    pause(0.8)
    for name in ("AI / ML", "Developer Tools", "FinTech"):
        btn = pg.get_by_role("button", name=name, exact=True)
        if btn.get_attribute("aria-pressed") != "true":
            click(btn, 0.35)
    pause(0.6)
    click(pg.get_by_role("button", name="Find my matches"), 0.5)

    # --- 3. Ranked founders
    pg.wait_for_selector("article", timeout=20000)
    caption("3 · 82 founders, ranked for you", "Every match explains why: skills, shared college or employer, interests")
    pause(1.5)
    move_to(pg.locator("article").first.get_by_text("Why they're relevant to you"))
    pause(2.2)
    move_to(pg.locator("article").first.get_by_text("Personal connection"))
    caption("Career fit and personal connection, scored separately")
    pause(2.0)
    pick("Sort", "personal connection")
    caption("Sort by what you have in common", "Shared college and employers rise to the top")
    pause(2.6)
    pick("Sort", "best overall match")
    pause(0.8)

    # --- Founder profile
    click(pg.locator("article").first.get_by_role("button", name="View profile"), 0.8)
    expect(pg.get_by_text("Match breakdown")).to_be_visible()
    caption("A sourced profile for every founder", "Background, company, a public source link and a 7-part score breakdown")
    pause(2.0)
    smooth_scroll(420, 1200)
    caption("Email finding, stated honestly", "Pattern-inferred address, live mail-server check, and the date it was checked")
    pause(2.4)
    smooth_scroll(-600, 900)

    # --- 4. Email
    click(pg.get_by_role("button", name="Generate email"), 0.5)
    body = pg.get_by_label("Email body")
    expect(body).to_have_value(re.compile(r"^Hi "), timeout=30000)
    caption("4 · A personal first email, written from verified facts", "Nothing invented: every claim comes from your CV or the founder's source")
    pause(2.6)
    click(pg.get_by_role("radio", name="Friendly"), 0.2)
    click(pg.get_by_role("button", name="Regenerate"), 1.4)
    caption("Pick a tone, edit every sentence", "Friendly adds a personal line from your answers")
    pause(1.8)
    click(pg.get_by_role("button", name="Preview"), 0.6)
    caption("Your CV goes with it", "Review the exact email before it is sent")
    pause(1.2)
    smooth_scroll(260)
    pause(1.4)
    click(pg.get_by_role("button", name="Send test email"), 0.4)
    expect(pg.get_by_text("Test email submitted").first).to_be_visible(timeout=15000)
    caption("Test mode: it goes only to your own inbox", "Real founders are never emailed from this tool")
    pause(2.2)

    # --- Batch drafts
    pg.goto(BASE + "/discover"); pg.wait_for_selector("article")
    caption("Writing to several founders? Draft them all at once")
    pause(0.6)
    for i in (1, 2, 3):
        click(pg.locator("article").nth(i).get_by_role("button", name="Save"), 0.35)
    pg.evaluate("window.scrollTo({top: 0, behavior: 'smooth'})"); pause(0.6)
    click(pg.get_by_role("button", name=re.compile("Draft emails for saved")), 0.6)
    click(pg.get_by_role("button", name=re.compile(r"Generate \d+ drafts")), 0.2)
    expect(pg.get_by_text(re.compile(r"\d drafted"))).to_be_visible(timeout=30000)
    pause(1.4)
    click(pg.get_by_role("button", name="Review drafts"), 0.8)

    # --- 5. Track
    caption("5 · Track every conversation", "From draft to test sent, follow-up, reply and meeting booked")
    pause(2.4)
    click(pg.get_by_role("tab", name="Test inbox"), 0.8)
    caption("The test inbox shows exactly what was sent", "With your CV attached")
    pause(2.6)

    # --- Follow-up, meeting, thank-you
    click(pg.get_by_role("tab", name="Pipeline"), 0.6)
    click(pg.get_by_role("button", name="Table"), 0.6)
    sent_row = pg.locator("table tbody tr", has_text="Test sent").first
    click(sent_row.locator("a").nth(1), 0.8)
    expect(body).to_have_value(re.compile(r"^Hi "), timeout=20000)
    thread = pg.locator("h2", has_text="Next emails in this thread")
    move_to(thread)
    caption("No reply yet? Write a short follow-up", "Then a thank-you note after the call")
    click(pg.get_by_role("button", name="Write follow-up"), 1.0)
    pause(1.4)
    pg.once("dialog", lambda d: d.accept())
    pick("Outreach status", "Meeting booked")
    pause(0.8)
    click(pg.get_by_role("button", name="Write thank-you note"), 1.0)
    caption("Meeting booked", "A thank-you note, ready to edit")
    pause(2.2)

    # --- Analytics
    pg.goto(BASE + "/dashboard"); pg.wait_for_load_state("networkidle")
    caption("See what is working", "Emails sent, replies and meetings over any range")
    pause(1.0)
    move_to(pg.get_by_role("button", name="7 days"))
    pg.get_by_role("button", name="7 days").click()
    smooth_scroll(250)
    pause(2.6)
    pg.evaluate("window.scrollTo({top: 0, behavior: 'smooth'})"); pause(0.8)
    caption("FounderConnect", "Upload your CV, find the right founders, send a personal email")
    pause(3.0)
    print(f"recorded {time.time() - t0:.1f}s")
    video_path = pg.video.path()
    ctx.close()
    browser.close()
    print("VIDEO", video_path)
