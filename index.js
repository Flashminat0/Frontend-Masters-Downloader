import fs from "fs";
import path from "path";
import readline from "readline";
import { chromium } from "playwright";
import { spawn } from "child_process";

const BINARY_PATH = path.resolve(process.cwd(), "N_m3u8DL-RE");
const OUTPUT_ROOT = path.resolve(process.cwd(), "export");
const USER_DATA_DIR = path.join(process.cwd(), "pw-profile");
const TMP_DIR = path.resolve(process.cwd(), "tmp");

const courseUrlRaw = process.argv[2];
if (!courseUrlRaw) {
  console.error('Usage: node index.js "https://frontendmasters.com/courses/<course>/"');
  process.exit(1);
}
const courseUrl = new URL(courseUrlRaw).toString();

// --- HELPERS ---
function sanitize(name) {
  return String(name ?? "")
    .replace(/&/g, "and") 
    .replace(/[\/\\:*?"<>|]/g, " - ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);
}
function pad2(n) { return String(n).padStart(2, "0"); }
function pad4(n) { return String(n).padStart(4, "0"); }

async function waitForEnter(msg) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((res) => rl.question(msg, (ans) => { rl.close(); res(ans); }));
}

async function downloadVttLocally(vttUrl, savePath, rawHeaders) {
    try {
        const cleanHeaders = Object.keys(rawHeaders)
            .filter(key => !key.startsWith(':'))
            .reduce((obj, key) => {
                obj[key] = rawHeaders[key];
                return obj;
            }, {});

        const response = await fetch(vttUrl, { headers: cleanHeaders });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        
        const buffer = await response.arrayBuffer();
        if (!fs.existsSync(TMP_DIR)) fs.mkdirSync(TMP_DIR, { recursive: true });
        fs.writeFileSync(savePath, Buffer.from(buffer));
        return true;
    } catch (e) {
        console.error(`\n   > [DEBUG ERROR] VTT Download Failed: ${e.message}`);
        return false;
    }
}

// --- INIT ---
if (fs.existsSync(TMP_DIR)) { try { fs.rmSync(TMP_DIR, { recursive: true, force: true }); } catch(e) {} }
fs.mkdirSync(TMP_DIR, { recursive: true });
fs.mkdirSync(OUTPUT_ROOT, { recursive: true });

const context = await chromium.launchPersistentContext(USER_DATA_DIR, { headless: false, channel: "chrome" });
const page = await context.newPage();
await page.goto(courseUrl, { waitUntil: "domcontentloaded" });

await waitForEnter("\n1. Login in Chrome.\n2. Navigate to TOC.\n3. Press Enter here.\n");

const titleEl = await page.locator('xpath=//*[@id="main-content"]/header/div/div[1]/h1').first();
const teacherEl = await page.locator('xpath=//*[@id="main-content"]/header/div/div[1]/div[1]/div/div[2]/div[1]/a').first();
const courseTitle = sanitize(await titleEl.textContent() || "Course");
const teacherName = sanitize(await teacherEl.textContent() || "Teacher");

const courseDir = path.join(OUTPUT_ROOT, `${courseTitle} - ${teacherName}`);
if (!fs.existsSync(courseDir)) fs.mkdirSync(courseDir, { recursive: true });

const toc = await page.evaluate(() => {
    const nodes = Array.from(document.querySelectorAll(".Course-Lesson-Group, ul.Course-Lesson-List"));
    const sections = []; let current = null;
    for (const node of nodes) {
        if (node.classList.contains("Course-Lesson-Group")) {
            current = { title: node.querySelector("h3")?.textContent?.trim() || "Section", lessons: [] };
            sections.push(current);
        } else if (current) {
            node.querySelectorAll("li.Course-Lesson-List-Item").forEach(li => {
                const a = li.querySelector("h3.title a");
                current.lessons.push({ title: a?.textContent?.trim(), href: a?.getAttribute("href") });
            });
        }
    }
    return sections;
});

let globalIndex = 0;
const total = toc.reduce((a, s) => a + s.lessons.length, 0);

for (const section of toc) {
    const sectionFolderName = `${pad2(toc.indexOf(section) + 1)} - ${sanitize(section.title)}`;
    const sectionPath = path.join(courseDir, sectionFolderName);
    if (!fs.existsSync(sectionPath)) fs.mkdirSync(sectionPath, { recursive: true });

    for (const lesson of section.lessons) {
        globalIndex++;
        const saveName = `${pad4(globalIndex)} - ${sanitize(lesson.title)}`;
        const finalMp4Path = path.join(sectionPath, `${saveName}.mp4`);

        // --- CHECK FOR EXISTING FILE ---
        if (fs.existsSync(finalMp4Path)) {
            console.log(`\n[${globalIndex}/${total}] --- ${lesson.title} ---`);
            console.log(`   > Skipping: File already exists.`);
            continue; // Skip directly to next loop iteration
        }
        // -------------------------------

        const lessonUrl = new URL(lesson.href, "https://frontendmasters.com").toString();
        console.log(`\n[${globalIndex}/${total}] --- ${lesson.title} ---`);

        let success = false;
        let attempts = 0;

        while (!success && attempts < 3) {
            attempts++;
            let state = { m3u8_1080: null, vtt_url: null, tsCookie: null, ua: null, vttHeaders: null };

            const listener = async (req) => {
                const u = req.url();
                if (u.includes('.m3u8') && u.includes('index_1080')) state.m3u8_1080 = u;
                if (u.includes('.vtt')) {
                    state.vtt_url = u;
                    state.vttHeaders = await req.allHeaders();
                }
                if (u.includes('.ts')) {
                    const headers = await req.allHeaders();
                    const cookie = headers['cookie'] || headers['Cookie'];
                    if (cookie) {
                        state.tsCookie = cookie;
                        state.ua = headers['user-agent'] || headers['User-Agent'];
                    }
                }
            };

            page.on('request', listener);
            await page.goto(lessonUrl, { waitUntil: 'domcontentloaded' });

            while (!state.m3u8_1080 || !state.tsCookie || !state.vtt_url) {
                readline.cursorTo(process.stdout, 0);
                process.stdout.write(`   > [Attempt ${attempts}] Status: [1080p: ${state.m3u8_1080 ? 'OK' : 'WAITING'}] [VTT: ${state.vtt_url ? 'OK' : 'CLICK CC'}] [Cookie: ${state.tsCookie ? 'OK' : 'WAITING'}]`);
                await new Promise(r => setTimeout(r, 1000));
            }
            console.log("\n   > High-Quality Assets Captured.");
            page.off('request', listener);

            const localVttPath = path.resolve(TMP_DIR, `${saveName}.vtt`);
            console.log(`   > Downloading subtitles...`);
            
            if (!state.vttHeaders) {
                console.error("   > Headers missing. Refreshing page...");
                continue; 
            }

            const subOk = await downloadVttLocally(state.vtt_url, localVttPath, state.vttHeaders);

            if (!subOk) {
                console.error("   > VTT Download failed. Refreshing page for new session...");
                await new Promise(r => setTimeout(r, 2000));
                continue;
            }

            const finalCommand = `"${BINARY_PATH}" "${state.m3u8_1080}" ` +
                `--mux-import path="${localVttPath}":lang=en:name="English" ` +
                `--save-name "${saveName}" --save-dir "${sectionPath}" --tmp-dir "${TMP_DIR}" ` +
                `--select-video best --select-audio best --live-perform-as-vod -M mux-after-done:format=mp4 ` +
                `-H "User-Agent: ${state.ua}" -H "Referer: https://frontendmasters.com/" ` +
                `-H "Origin: https://frontendmasters.com" -H "Cookie: ${state.tsCookie}" --no-log`;

            try {
                await new Promise((resolve, reject) => {
                    const child = spawn(finalCommand, { shell: true, stdio: 'inherit' });
                    child.on('exit', (code) => code === 0 ? resolve() : reject(new Error(`Exit ${code}`)));
                    child.on('error', (err) => reject(err));
                });
                console.log(`   > [SUCCESS] Finished: ${saveName}`);
                success = true;
            } catch (err) {
                console.error(`   > [ERROR] Downloader failed: ${err.message}. Retrying...`);
            } finally {
                if (fs.existsSync(localVttPath)) { try { fs.unlinkSync(localVttPath); } catch(e) {} }
            }
        }
        
        if (!success) console.error(`   > [FATAL] Failed ${saveName} after maximum attempts.`);
        await new Promise(r => setTimeout(r, 2000));
    }
}

await context.close();