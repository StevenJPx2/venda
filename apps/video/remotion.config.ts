import { Config } from '@remotion/cli/config';
import { chromium } from 'playwright';

// Remotion's own headless Chrome (158) never finishes loading the root
// component on macOS here; Playwright's Chromium, used for the capture too, does.
Config.setBrowserExecutable(chromium.executablePath());
Config.setVideoImageFormat('jpeg');
Config.setJpegQuality(92);
