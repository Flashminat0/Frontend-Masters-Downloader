# Frontend Masters Course Downloader

A robust, semi-automated tool to archive your owned Frontend Masters courses for offline viewing. This script mimics real user behavior to safely download high-quality video (1080p) and subtitles without triggering anti-bot protection mechanisms.

**Note:** This is **NOT** a fully headless automated scraper. It requires manual user interaction (clicking play, selecting quality) for each lesson to ensure valid authentication tokens are captured.

## Features

* **High Quality**: Downloads streams in the highest available quality (1080p).
* **Subtitles**: Automatically captures and embeds English subtitles (VTT) into the final MP4.
* **Folder Organization**: Neatly organizes content into `Course Name/Section/Lesson` structure.
* **Smart Resume**: Checks for existing files and skips already downloaded lessons to save time.
* **Robust Retry Logic**: Automatically reloads the page and retries if a download fails due to network issues or expired tokens.
* **Safe**: Uses a real Chrome browser instance (via Playwright) to avoid typical "bot" detection.

## Prerequisites

1.  **Node.js**: Ensure you have Node.js installed (v16+ recommended).
2.  **N_m3u8DL-RE**: You must download the specific binary downloader.
    * Download the latest release from [N_m3u8DL-RE Releases](https://github.com/nilaoda/N_m3u8DL-RE/releases).
    * Extract the binary (e.g., `N_m3u8DL-RE` or `N_m3u8DL-RE.exe`) and place it in the **root** of this project folder.
3.  **FFmpeg**: Required for muxing video and audio. Ensure `ffmpeg` is installed and available in your system PATH.

## Installation

1.  Clone this repository or download the source code.
2.  Install dependencies:
    ```bash
    npm install
    ```
3.  (Optional) Install Playwright browsers if prompted:
    ```bash
    npx playwright install chrome
    ```

## Usage

Run the script by providing the URL of the course you want to download.

```bash
node index.js "[https://frontendmasters.com/courses/YOUR-COURSE-SLUG/](https://frontendmasters.com/courses/YOUR-COURSE-SLUG/)"

```

### The Workflow (Manual Interaction Required)

1. **Login**: A Chrome window will open. Log in to your Frontend Masters account manually.
2. **Navigate**: Go to the specific course page you provided in the command.
3. **Start**: Press **Enter** in your terminal when the "Table of Contents" is visible on the page.
4. **Lesson Loop**:
* The browser will navigate to the first lesson.
* **ACTION REQUIRED**:
1. Click **Play**.
2. Click the **Gear Icon** (Settings) and select **1080p** (if not already selected).
3. Click the **CC Button** to enable subtitles.


* Once the script detects the 1080p stream and subtitle headers, it will automatically start the download in your terminal.
* Wait for the download to finish. The script will automatically move to the next lesson.
* Repeat the **ACTION REQUIRED** steps for the next video.



## Output Structure

Downloads are saved in the `export` directory:

```text
export/
└── Course Name - Teacher Name/
    ├── 01 - Section Name/
    │   ├── 0001 - Lesson Title.mp4
    │   └── 0002 - Lesson Title.mp4
    └── 02 - Section Name/
        └── ...

```

## Troubleshooting

* **"Process exited with code 1" / ENOENT**: Ensure `N_m3u8DL-RE` is in the root folder and has executable permissions (`chmod +x N_m3u8DL-RE` on Mac/Linux).
* **Stuck on "WAITING"**: Make sure you have actually selected **1080p** and clicked **CC** in the video player. The script waits for these specific network requests to capture the authentication cookies.

## Disclaimer

This tool is for **educational and personal archiving purposes only**. Do not use this tool to distribute copyrighted material. Use responsibly and in accordance with Frontend Masters' Terms of Service.

```

```