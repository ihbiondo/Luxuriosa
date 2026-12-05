import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const BASE_URL = process.env.E2E_BASE_URL || "http://127.0.0.1:4173";
const SCREENSHOT_DIR = process.env.AUTH_VISUAL_SCREENSHOT_DIR || "";
const REPORT_PATH = process.env.AUTH_VISUAL_REPORT_PATH || "";

const mockSupabaseModule = 