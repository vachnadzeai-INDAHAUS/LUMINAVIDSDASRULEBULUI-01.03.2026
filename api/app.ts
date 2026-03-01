import express from 'express';
import type { Request } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import http from 'http';
import https from 'https';
import { spawn, type ChildProcessWithoutNullStreams } from 'child_process';
import archiver from 'archiver';
import { v4 as uuidv4 } from 'uuid';
import cors from 'cors';

const app = express();

// Basic Middleware
app.use(cors());
// app.use(express.json()); // Moved down

// Debug middleware
app.use((req, res, next) => {
    console.log(`[${req.method}] ${req.url}`);
    console.log('Headers:', JSON.stringify(req.headers, null, 2));
    next();
});

app.use(express.json());

// Paths
const UPLOADS_DIR = path.join(process.cwd(), 'uploads');
const OUTPUTS_DIR = path.join(process.cwd(), 'outputs');
const GEN_VIDEO_DIR = path.join(process.cwd(), 'GEN VIDEO');
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR);
if (!fs.existsSync(OUTPUTS_DIR)) fs.mkdirSync(OUTPUTS_DIR);
if (!fs.existsSync(GEN_VIDEO_DIR)) fs.mkdirSync(GEN_VIDEO_DIR, { recursive: true });

// Keep GEN VIDEO clean: move non-video files out (if any accidental copies exist)
try {
    const recoveredDir = path.join(UPLOADS_DIR, '_restored_from_gen_video');
    if (!fs.existsSync(recoveredDir)) fs.mkdirSync(recoveredDir, { recursive: true });
    for (const name of fs.readdirSync(GEN_VIDEO_DIR)) {
        const lower = name.toLowerCase();
        if (lower.endsWith('.mp4') || lower.endsWith('.mov') || lower.endsWith('.mkv') || lower.endsWith('.webm')) continue;
        const src = path.join(GEN_VIDEO_DIR, name);
        const dst = path.join(recoveredDir, name);
        try {
            if (fs.statSync(src).isFile()) fs.renameSync(src, dst);
        } catch {}
    }
} catch (e) {
    console.warn(`[GEN VIDEO] cleanup warning: ${e}`);
}


// Multer Configuration
type RequestWithJobId = Request & { jobId?: string };

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    // We attach jobId to req in the middleware before upload
    const jobId = (req as RequestWithJobId).jobId ?? 'unknown';
    console.log(`[Multer] Uploading file ${file.originalname} for job ${jobId}`);
    const jobDir = path.join(UPLOADS_DIR, jobId);
    if (!fs.existsSync(jobDir)) fs.mkdirSync(jobDir, { recursive: true });
    cb(null, jobDir);
  },
  filename: (req, file, cb) => {
    console.log(`[Multer] Saving file ${file.originalname}`);
    cb(null, file.originalname);
  }
});
const upload = multer({ storage: storage });

// Types & State
type JobStatus = 'queued' | 'running' | 'done' | 'error' | 'canceled';

type TextOverlay = {
  enabled?: boolean;
  text?: string;
  title?: string;
  price?: string;
  phone?: string;
  position?: string;
  positionX?: number;
  positionY?: number;
  color?: string;
  showLogo?: boolean;
  font?: string;
  fontFamily?: string;
  fontKey?: string;
  fontSize?: number;
  fontSizeUnit?: 'px' | 'percent';
  fontSizes?: {
    title?: number;
    price?: number;
    phone?: number;
  };
  textScale?: number;
  fontWeights?: {
    title?: number;
    price?: number;
    phone?: number;
  };
  letterSpacing?: {
    title?: number;
    price?: number;
    phone?: number;
  };
  lineHeight?: number;
  lineGap?: number;
  rooms?: string;
  area?: string;
};

type JobSettings = {
  fps?: number;
  secondsPerImage?: number;
  transition?: string;
  musicVolume?: number;
  transitionDuration?: number;
  platforms?: Record<string, boolean>;
  formats?: Record<string, string>;
  musicFile?: string;
  textOverlay?: TextOverlay;
};

interface Job {
  id: string;
  status: JobStatus;
  images: string[];
  settings: JobSettings;
  propertyId: string;
  createdAt: number;
  outputDir: string;
  files?: string[];
  zipFile?: string;
  error?: string;
  process?: ChildProcessWithoutNullStreams; 
  progress?: Record<string, number>; // Store progress per format
}

const jobs: Record<string, Job> = {};
const queue: string[] = [];
let isProcessing = false;

function setAllProgress(job: Job, value: number) {
    const v = Math.max(0, Math.min(100, Math.round(value)));
    if (!job.progress) {
        job.progress = { '9x16': v, '1x1': v, '4x5': v, '16x9': v };
        return;
    }
    (Object.keys(job.progress) as Array<keyof typeof job.progress>).forEach((k) => {
        const current = Number(job.progress?.[k] ?? 0);
        if (v >= current) job.progress![k] = v;
    });
}

// Queue Processor
async function processQueue() {
    console.log(`[DEBUG] processQueue called. isProcessing: ${isProcessing}, queue: ${queue.length}, queue contents: ${queue.join(', ')}`);
    if (isProcessing || queue.length === 0) return;
    
    const jobId = queue.shift();
    if (!jobId) return;
    
    const job = jobs[jobId];
    if (!job || job.status === 'canceled') {
        processQueue();
        return;
    }

    isProcessing = true;
    job.status = 'running';
    job.progress = {
        '9x16': 0,
        '1x1': 0,
        '4x5': 0,
        '16x9': 0
    };
    
    // Create output dir
    if (!fs.existsSync(job.outputDir)) fs.mkdirSync(job.outputDir, { recursive: true });

    console.log(`Starting job ${jobId}`);

    // Determine python command (python or python3) or exe
    const isWin = process.platform === 'win32';
    
    // Check if bundled exe exists (for packaged app)
    // In dev: api/bin/generator.exe
    // In prod (packaged): resources/bin/generator.exe or similar
    const bundledExe = path.join(process.cwd(), 'api', 'bin', 'generator.exe');
    // process.resourcesPath might be undefined in child process, pass via env
    const resourcesPath = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
    const resPath = resourcesPath ?? process.env.RESOURCES_PATH ?? '';
    const bundledExeProd = path.join(resPath, 'bin', 'generator.exe');
    
    // Debug log for paths
    console.log("CWD:", process.cwd());
    console.log("Bundled Exe Dev:", bundledExe);
    console.log("Bundled Exe Prod:", bundledExeProd);
    console.log("Resources Path:", resourcesPath);

    let cmd = '';
    let args: string[] = [];
    
    // Script path for dev mode
    const scriptPath = path.join(process.cwd(), 'api', 'generator', 'generator.py');

    const isDev = process.env.NODE_ENV !== 'production';

    if (!isDev && fs.existsSync(bundledExe)) {
        console.log("Using local bundled generator.exe");
        cmd = bundledExe;
        args = [
            '--images', ...job.images,
            '--id', job.propertyId,
            '--output', job.outputDir,
            '--settings', JSON.stringify(job.settings)
        ];
    } else if (!isDev && fs.existsSync(bundledExeProd)) {
         console.log("Using prod bundled generator.exe");
         cmd = bundledExeProd;
         args = [
            '--images', ...job.images,
            '--id', job.propertyId,
            '--output', job.outputDir,
            '--settings', JSON.stringify(job.settings)
        ];
    } else {
        // Fallback to python script
        console.log("Using python script");
        
        // Use full Python path on Windows
        const pythonPath = isWin 
            ? 'C:\\Users\\User\\AppData\\Local\\Programs\\Python\\Python311\\python.exe'
            : 'python3';
        
        // If we are here in prod, it means generator.exe is missing!
        console.error("CRITICAL: Generator executable not found!");
        console.log("Job images:", job.images);
        console.log("Job images count:", job.images.length);
        
        // Fix: pass images as comma-separated or ensure proper array spreading
        args = [
            scriptPath,
            '--images', ...job.images,
            '--id', job.propertyId,
            '--output', job.outputDir,
            '--settings', JSON.stringify(job.settings)
        ];
        cmd = pythonPath;
    }

    console.log(`Executing: ${cmd} ${args.length > 5 ? args.slice(0, 5).join(' ') + ' ...' : args.join(' ')}`);

    const child = spawn(cmd, args);
    job.process = child;

    let stdout = '';
    let stderr = '';

    child.on('error', (err) => {
        console.error(`[Job ${jobId}] Failed to spawn python process: ${err}`);
        job.status = 'error';
        job.error = `Failed to spawn python process: ${err.message}`;
        isProcessing = false;
        processQueue();
    });

    child.stdout.on('data', (data) => {
        const str = data.toString();
        stdout += str;
        console.log(`[Job ${jobId}] ${str.trim()}`);
    });

    child.stderr.on('data', (data) => {
        const str = data.toString();
        
        // Parse progress: ::PROGRESS::format::percent
        // Could be multiple lines
        const lines = str.split('\n');
        for (const line of lines) {
            const progressMatch = line.match(/::PROGRESS::(.*?)::(\d+)/);
            if (progressMatch && job.progress) {
                const fmt = progressMatch[1];
                const pct = parseInt(progressMatch[2]);
                if (job.progress[fmt] !== undefined) {
                    const current = job.progress[fmt] || 0;
                    // Keep progress monotonic in UI to avoid visible jump up/down
                    const scaledPct = Math.round((pct / 100) * 90);
                    if (scaledPct >= current) {
                        job.progress[fmt] = scaledPct;
                    }
                }
            } else if (line.trim()) {
                stderr += line + '\n';
                console.error(`[Job ${jobId} ERR] ${line.trim()}`);
            }
        }
    });

    child.on('close', async (code) => {
        job.process = undefined;
        isProcessing = false;

        if (code === 0) {
            try {
                // Parse stdout for last JSON line
                const lines = stdout.trim().split('\n');
                // Find the line that looks like JSON result
                let result = null;
                for (let i = lines.length - 1; i >= 0; i--) {
                    try {
                        const parsed = JSON.parse(lines[i]);
                        if (parsed.status) {
                            result = parsed;
                            break;
                        }
                    } catch (error) {
                        void error;
                    }
                }
                
                if (result && result.status === 'success') {
                    job.files = result.files;

                    // Validate outputs are real files (exists + size > 0) before marking done
                    const invalidOutputs: string[] = [];
                    for (const f of (job.files || [])) {
                        const pth = path.join(job.outputDir, f);
                        try {
                            const st = fs.statSync(pth);
                            if (!st.isFile() || st.size <= 0) {
                                invalidOutputs.push(`${f} (size=${st.size})`);
                            }
                        } catch {
                            invalidOutputs.push(`${f} (missing)`);
                        }
                    }

                    if (invalidOutputs.length > 0) {
                        job.status = 'error';
                        job.error = `Output validation failed: ${invalidOutputs.join(', ')}`;
                    } else {
                        // Create ZIP
                        const zipName = `${job.propertyId}_output.zip`;
                        const zipPath = path.join(job.outputDir, zipName);

                        setAllProgress(job, 90);
                        await createZip(job.outputDir, job.files!, zipPath);
                        job.zipFile = zipPath;
                        setAllProgress(job, 97);
                        mirrorGeneratedVideosToGenVideo(job);
                        setAllProgress(job, 100);
                        job.status = 'done';
                    }
                } else {
                    job.status = 'error';
                    job.error = result?.message || 'Unknown python error (no JSON result)';
                }
            } catch (e) {
                job.status = 'error';
                job.error = 'Failed to parse generator output: ' + e;
            }
        } else {
            if (job.status !== 'canceled') {
                job.status = 'error';
                job.error = `Generator exited with code ${code}. Stderr: ${stderr}`;
            }
        }
        
        // Trigger next job
        processQueue();
    });
}


function mirrorGeneratedVideosToGenVideo(job: Job): void {
    if (!job.files || job.files.length === 0) return;
    for (const f of job.files) {
        if (!f.toLowerCase().endsWith('.mp4')) continue;
        const src = path.join(job.outputDir, f);
        const dst = path.join(GEN_VIDEO_DIR, f);
        try {
            if (fs.existsSync(src)) {
                fs.copyFileSync(src, dst);
            }
        } catch (e) {
            console.warn(`[GEN VIDEO] Failed to mirror ${f}: ${e}`);
        }
    }
}

function createZip(sourceDir: string, files: string[], outPath: string): Promise<void> {
    return new Promise((resolve, reject) => {
        const output = fs.createWriteStream(outPath);
        const archive = archiver('zip', { zlib: { level: 9 } });
        
        output.on('close', () => resolve());
        archive.on('error', (err) => reject(err));
        
        archive.pipe(output);
        files.forEach(f => {
            archive.file(path.join(sourceDir, f), { name: f });
        });
        archive.finalize();
    });
}

const detectSourceLanguage = (text: string) => {
    if (/[ᄀ-ᇿ\u1100-\u11FF\u3130-\u318F\uAC00-\uD7AF]/.test(text)) return 'ko';
    if (/[\u10A0-\u10FF]/.test(text)) return 'ka';
    if (/[\u0400-\u04FF]/.test(text)) return 'ru';
    return 'en';
};

const translateWithLibre = async (text: string, target: string) => {
    const endpoints = [
        process.env.LIBRETRANSLATE_URL,
        'https://libretranslate.com/translate',
        'https://libretranslate.de/translate'
    ].filter(Boolean) as string[];
    const payload = { q: text, source: 'auto', target, format: 'text' };

    for (const endpoint of endpoints) {
        if (typeof fetch === 'function') {
            try {
                const response = await fetch(endpoint, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
                if (!response.ok) continue;
                const data = await response.json();
                const translated = typeof data?.translatedText === 'string' ? data.translatedText : null;
                if (translated) return translated;
            } catch {
                continue;
            }
        }

        const result = await new Promise<string | null>((resolve) => {
            try {
                const url = new URL(endpoint);
                const data = JSON.stringify(payload);
                const client = url.protocol === 'http:' ? http : https;
                const req = client.request(
                    {
                        hostname: url.hostname,
                        port: url.port || (url.protocol === 'http:' ? 80 : 443),
                        path: url.pathname + url.search,
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'Content-Length': Buffer.byteLength(data)
                        }
                    },
                    (resp) => {
                        let body = '';
                        resp.on('data', (chunk) => {
                            body += chunk.toString();
                        });
                        resp.on('end', () => {
                            if (!resp.statusCode || resp.statusCode < 200 || resp.statusCode >= 300) {
                                resolve(null);
                                return;
                            }
                            try {
                                const parsed = JSON.parse(body);
                                resolve(typeof parsed?.translatedText === 'string' ? parsed.translatedText : null);
                            } catch {
                                resolve(null);
                            }
                        });
                    }
                );
                req.on('error', () => resolve(null));
                req.write(data);
                req.end();
            } catch {
                resolve(null);
            }
        });
        if (result) return result;
    }

    return null;
};

const translateWithMyMemory = async (text: string, target: string) => {
    const source = detectSourceLanguage(text);
    const endpoint = 'https://api.mymemory.translated.net/get';
    const params = new URLSearchParams({
        q: text,
        langpair: `${source}|${target}`
    });
    const url = `${endpoint}?${params.toString()}`;

    if (typeof fetch === 'function') {
        try {
            const response = await fetch(url);
            if (!response.ok) return null;
            const data = await response.json();
            const translated = data?.responseData?.translatedText;
            return typeof translated === 'string' && translated.trim() ? translated : null;
        } catch {
            return null;
        }
    }

    return new Promise<string | null>((resolve) => {
        try {
            const parsedUrl = new URL(url);
            const client = parsedUrl.protocol === 'http:' ? http : https;
            const req = client.request(
                {
                    hostname: parsedUrl.hostname,
                    port: parsedUrl.port || (parsedUrl.protocol === 'http:' ? 80 : 443),
                    path: parsedUrl.pathname + parsedUrl.search,
                    method: 'GET'
                },
                (resp) => {
                    let body = '';
                    resp.on('data', (chunk) => {
                        body += chunk.toString();
                    });
                    resp.on('end', () => {
                        if (!resp.statusCode || resp.statusCode < 200 || resp.statusCode >= 300) {
                            resolve(null);
                            return;
                        }
                        try {
                            const data = JSON.parse(body);
                            const translated = data?.responseData?.translatedText;
                            resolve(typeof translated === 'string' && translated.trim() ? translated : null);
                        } catch {
                            resolve(null);
                        }
                    });
                }
            );
            req.on('error', () => resolve(null));
            req.end();
        } catch {
            resolve(null);
        }
    });
};

// Routes

app.post('/api/translate', async (req, res) => {
    const text = typeof req.body?.text === 'string' ? req.body.text : '';
    const target = typeof req.body?.target === 'string' ? req.body.target : '';
    if (!text.trim()) return res.json({ text: '' });
    if (target === 'ka' || !target) return res.json({ text });
    if (!['en', 'ru', 'ka'].includes(target)) return res.status(400).json({ error: 'Invalid target' });

    const translated = await translateWithLibre(text, target);
    if (translated) return res.json({ text: translated });

    const fallback = await translateWithMyMemory(text, target);
    return res.json({ text: fallback ?? text });
});

// 1. Create Job
app.post('/api/generate', upload.fields([{ name: 'images', maxCount: 100 }, { name: 'music', maxCount: 1 }]), (req, res) => {
    try {
        // Use frontend-provided jobId if available, otherwise generate new
        const jobId = req.body.jobId || uuidv4();
        (req as RequestWithJobId).jobId = jobId;
        const propertyId = req.body.propertyId || 'prop';
        const settings = JSON.parse(req.body.settings || '{}') as JobSettings;
        const textOverlay = JSON.parse(req.body.textOverlay || '{}') as TextOverlay;

        const rawText = typeof textOverlay.text === 'string' ? textOverlay.text : '';
        const rawTitle = typeof textOverlay.title === 'string' ? textOverlay.title : '';
        const rawPrice = typeof textOverlay.price === 'string' ? textOverlay.price : '';
        const rawPhone = typeof textOverlay.phone === 'string' ? textOverlay.phone : '';
        const sanitizeInline = (v: string) => v.replace(/[\r\n]+/g, ' ').replace(/\s{2,}/g, ' ').trim();

        const sanitizedText = sanitizeInline(rawText);
        const sanitizedTitle = sanitizeInline(rawTitle);
        const sanitizedPrice = sanitizeInline(rawPrice);
        const sanitizedPhone = sanitizeInline(rawPhone);

        const limitedText = sanitizedText.length > 200 ? sanitizedText.slice(0, 200) : sanitizedText;
        const limitedTitle = sanitizedTitle.length > 120 ? sanitizedTitle.slice(0, 120) : sanitizedTitle;
        const limitedPrice = sanitizedPrice.length > 80 ? sanitizedPrice.slice(0, 80) : sanitizedPrice;
        const limitedPhone = sanitizedPhone.length > 80 ? sanitizedPhone.slice(0, 80) : sanitizedPhone;
        const clampNumber = (value: unknown, fallback: number, min: number, max: number) => {
            const num = typeof value === 'number' ? value : Number(value);
            if (Number.isNaN(num)) return fallback;
            return Math.min(max, Math.max(min, num));
        };
        const normalizedFontSizeUnit = textOverlay.fontSizeUnit === 'px' ? 'px' : 'percent';
        const normalizedTextOverlay: TextOverlay = {
            ...textOverlay,
            text: limitedText,
            title: limitedTitle,
            price: limitedPrice,
            phone: limitedPhone,
            enabled: (limitedText.length > 0 || limitedTitle.length > 0 || limitedPrice.length > 0 || limitedPhone.length > 0) ? (textOverlay.enabled ?? true) : false,
            positionX: clampNumber(textOverlay.positionX, 50, 0, 100),
            positionY: clampNumber(textOverlay.positionY, 50, 0, 100),
            fontSize: clampNumber(textOverlay.fontSize, 100, 10, 300),
            fontSizeUnit: normalizedFontSizeUnit
        };
        if (rawText && rawText !== limitedText) {
            console.log(`[TextOverlay] text trimmed or limited: ${rawText.length} -> ${limitedText.length}`);
        }
        
        const filesMap = req.files as Record<string, Express.Multer.File[]> | undefined;
        let files = filesMap?.images?.map((file) => file.path) ?? [];
        let musicFile = filesMap?.music?.[0]?.path;
        
        console.log("Uploaded files:", req.files);
        console.log("Image files (before fix):", files);
        
        // Fix: If files were uploaded to 'unknown' folder, move them to correct job folder
        if (files.length > 0 && files[0].includes('unknown')) {
            const unknownDir = path.join(UPLOADS_DIR, 'unknown');
            const jobDir = path.join(UPLOADS_DIR, jobId);
            if (!fs.existsSync(jobDir)) fs.mkdirSync(jobDir, { recursive: true });
            
            // Move image files
            const newFiles: string[] = [];
            for (const filePath of files) {
                const filename = path.basename(filePath);
                const newPath = path.join(jobDir, filename);
                if (fs.existsSync(filePath)) {
                    fs.renameSync(filePath, newPath);
                    newFiles.push(newPath);
                    console.log(`[File Move] ${filename} -> ${newPath}`);
                }
            }
            files = newFiles;
            
            // Move music file if exists
            if (musicFile && musicFile.includes('unknown')) {
                const filename = path.basename(musicFile);
                const newPath = path.join(jobDir, filename);
                if (fs.existsSync(musicFile)) {
                    fs.renameSync(musicFile, newPath);
                    musicFile = newPath;
                    console.log(`[File Move] Music ${filename} -> ${newPath}`);
                }
            }
        }
        
        console.log("Image files (after fix):", files);
        console.log("Image count:", files.length);

        const job: Job = {
            id: jobId,
            status: 'queued',
            images: files,
            settings: { ...settings, musicFile, textOverlay: normalizedTextOverlay },
            propertyId,
            createdAt: Date.now(),
            outputDir: path.join(OUTPUTS_DIR, jobId)
        };

        jobs[jobId] = job;
        queue.push(jobId);
        
        console.log(`[DEBUG] Job ${jobId} added. Queue: ${queue.length}, isProcessing: ${isProcessing}`);
        processQueue(); 

        res.json({ jobId });
    } catch (e) {
        res.status(500).json({ error: String(e) });
    }
});


function scanJobArtifactsFromDisk(jobId: string) {
    const dir = path.join(OUTPUTS_DIR, jobId);
    if (!fs.existsSync(dir)) {
        return { files: [] as string[], zipFile: undefined as string | undefined };
    }
    const entries = fs.readdirSync(dir, { withFileTypes: true }).filter(e => e.isFile()).map(e => e.name);
    const files = entries.filter(n => n.toLowerCase().endsWith('.mp4'));
    const zipFile = entries.find(n => n.toLowerCase().endsWith('.zip'));
    return { files, zipFile };
}

// 2. Get Job Status
app.get('/api/jobs/:id', (req, res) => {
    const jobId = req.params.id;
    const job = jobs[jobId];

    // Prevent browser/proxy caching so progress is always live
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.set('Pragma', 'no-cache');
    res.set('Expires', '0');

    const disk = scanJobArtifactsFromDisk(jobId);

    // Fallback: if job state was lost (dev restart), recover done job from disk
    if (!job) {
        if (disk.files.length > 0 || disk.zipFile) {
            return res.json({
                jobId,
                status: 'done',
                files: disk.files,
                zipFile: disk.zipFile,
                error: undefined,
                progress: { '9x16': 100, '1x1': 100, '4x5': 100, '16x9': 100 }
            });
        }
        return res.status(404).json({ error: 'Job not found' });
    }

    const files = (job.files && job.files.length > 0) ? job.files : disk.files;
    const zipFile = job.zipFile ? path.basename(job.zipFile) : disk.zipFile;

    res.json({
        jobId: job.id,
        status: job.status,
        files,
        zipFile,
        error: job.error,
        progress: job.progress
    });
});

// 3. Download Artifacts
app.get('/api/jobs/:id/download/:filename', (req, res) => {
    const job = jobs[req.params.id];
    if (!job) return res.status(404).send('Job not found');
    
    const filename = req.params.filename;
    // Security check
    const isValid = (job.files && job.files.includes(filename)) || 
                    (job.zipFile && filename === path.basename(job.zipFile));
    
    if (!isValid) return res.status(403).send('Access denied');
    
    const filePath = path.join(job.outputDir, filename);
    if (!fs.existsSync(filePath)) return res.status(404).send('File not found');
    
    // Mirror only downloaded MP4 into local "GEN VIDEO" folder
    if (filename.toLowerCase().endsWith('.mp4')) {
        try {
            const targetPath = path.join(GEN_VIDEO_DIR, filename);
            fs.copyFileSync(filePath, targetPath);
        } catch (e) {
            console.warn(`[Download Mirror] Failed to copy ${filename} to GEN VIDEO: ${e}`);
        }
    }

    res.download(filePath);
});

// 4. Delete Output File
app.delete('/api/jobs/:id/files/:filename', (req, res) => {
    const job = jobs[req.params.id];
    if (!job) return res.status(404).json({ error: 'Job not found' });

    const filename = req.params.filename;
    const isValid = job.files && job.files.includes(filename);
    if (!isValid) return res.status(403).json({ error: 'Access denied' });

    const filePath = path.join(job.outputDir, filename);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);

    job.files = job.files?.filter(file => file !== filename);

    if (job.zipFile && fs.existsSync(job.zipFile)) {
        fs.unlinkSync(job.zipFile);
    }
    job.zipFile = undefined;

    res.json({ status: 'deleted', files: job.files, zipFile: job.zipFile });
});

// 5. Cancel Job
app.post('/api/jobs/:id/cancel', (req, res) => {
    const job = jobs[req.params.id];
    if (!job) return res.status(404).json({ error: 'Job not found' });
    
    if (job.status === 'running' && job.process) {
        job.process.kill();
        job.status = 'canceled';
        isProcessing = false;
        setTimeout(processQueue, 100); 
    } else if (job.status === 'queued') {
        job.status = 'canceled';
        const idx = queue.indexOf(job.id);
        if (idx > -1) queue.splice(idx, 1);
    }
    
    res.json({ status: 'canceled' });
});

// 6. List Jobs (Outputs Page)
app.get('/api/jobs', (req, res) => {
    // Prevent caching so UI sees new jobs immediately
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.set('Pragma', 'no-cache');
    res.set('Expires', '0');

    // In-memory jobs first
    const inMemory = Object.values(jobs)
        .map(j => {
            const disk = scanJobArtifactsFromDisk(j.id);
            return {
                jobId: j.id,
                propertyId: j.propertyId,
                status: j.status,
                createdAt: j.createdAt,
                filesCount: (j.files && j.files.length > 0) ? j.files.length : disk.files.length,
                hasZip: !!(j.zipFile || disk.zipFile)
            };
        });

    // Add disk-only jobs (survive dev restarts)
    const known = new Set(inMemory.map(j => j.jobId));
    const diskOnly: Array<{ jobId: string; propertyId: string; status: string; createdAt: number; filesCount: number; hasZip: boolean; }> = [];
    if (fs.existsSync(OUTPUTS_DIR)) {
        for (const dir of fs.readdirSync(OUTPUTS_DIR, { withFileTypes: true })) {
            if (!dir.isDirectory()) continue;
            const jobId = dir.name;
            if (known.has(jobId)) continue;
            const artifacts = scanJobArtifactsFromDisk(jobId);
            if (artifacts.files.length === 0 && !artifacts.zipFile) continue;
            const dirPath = path.join(OUTPUTS_DIR, jobId);
            let createdAt = Date.now();
            try {
                createdAt = fs.statSync(dirPath).mtimeMs;
            } catch {}
            diskOnly.push({
                jobId,
                propertyId: jobId,
                status: 'done',
                createdAt,
                filesCount: artifacts.files.length,
                hasZip: !!artifacts.zipFile
            });
        }
    }

    const list = [...inMemory, ...diskOnly].sort((a, b) => b.createdAt - a.createdAt);
    res.json(list);
});

// Root
app.get('/api', (req, res) => {
  res.send('Lumina Vids API Running');
});

export default app;
