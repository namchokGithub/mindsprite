# Product Vision

> Make sprite creation, management, animation, and export simple, accessible, and private

Mindsprite เป็น Web Application สำหรับจัดการ Sprite และ Sprite Sheet ตั้งแต่การนำเข้าภาพ ตัดเฟรม จัดเรียง ปรับตำแหน่ง ทดสอบ Animation ไปจนถึง Export Asset ที่พร้อมนำไปใช้ในการพัฒนาเกม โดยไม่ต้องติดตั้งโปรแกรมหรือสมัครสมาชิก

| Attribute            | Definition                |
| -------------------- | ------------------------- |
| Product Name         | Mindsprite                |
| Tagline              | Slice. Animate. Export.   |
| Product Type         | Sprite Management Toolkit |
| Platform             | Web Application           |
| Architecture Concept | Local-first               |
| Cloud Storage        | None                      |
| Local Storage Limit  | 888 MB                    |
| Account Required     | No                        |
| Business Model       | ยังไม่กำหนด               |

## Target Audience

**Indie Game Developers**

Primary Audienceนักพัฒนาเกมคนเดียวหรือทีมขนาดเล็กที่ต้องการจัดเตรียม Sprite พร้อมใช้งานในเกม โดยลดขั้นตอนการจัดการ Asset

**AI-assisted Game Creators**

Primary Audienceผู้สร้าง Game Asset ด้วย AI ที่ต้องการแก้ปัญหาเฟรมไม่เท่ากัน พื้นหลังไม่โปร่งใส และตำแหน่งตัวละครไม่สม่ำเสมอ

**Pixel Artists & 2D Artists**

Secondary Audienceนักวาดที่ต้องการจัดเรียง ตรวจสอบ Animation และ Export ผลงาน

## Core User Journey

**Import** นำเข้า Sprite Sheet หรือภาพแยกเฟรม

**Slice** ตรวจจับและตัดภาพออกเป็นแต่ละเฟรม

**Refine** ลบพื้นหลัง ปรับขนาด และจัดตำแหน่ง

**Organize** จัดกลุ่มเฟรมตาม Action และ Direction

**Animate** ทดสอบ Animation, FPS และ Frame Sequence

**Export** ส่งออก Asset ที่พร้อมนำไปใช้งาน

## Product Goals

| ID  | Goal                                         | Priority |
| --- | -------------------------------------------- | -------- |
| G01 | ลดเวลาในการเตรียม Sprite Asset               | Critical |
| G02 | รองรับ Sprite Sheet ที่มีโครงสร้างไม่สมบูรณ์ | Critical |
| G03 | ตรวจสอบ Animation ก่อนนำไปใช้งานจริง         | Critical |
| G04 | Export Asset พร้อมใช้งานกับเกมและเว็บไซต์    | Critical |
| G05 | ประมวลผลทั้งหมดภายในเครื่องผู้ใช้            | Critical |
| G06 | รองรับทั้ง Pixel Art และภาพ 2D ทั่วไป        | High     |
| G07 | ลดการสลับไปมาระหว่างหลายโปรแกรม              | High     |
| G08 | ใช้งานง่ายสำหรับผู้ไม่มีพื้นฐานด้าน Graphic  | High     |
| G09 | จัดเก็บและกลับมาทำงานต่อได้                  | High     |

## Product Principles

| Principle              | Description                                    |
| ---------------------- | ---------------------------------------------- |
| Local-first            | ข้อมูลอยู่ใน Browser ของผู้ใช้                 |
| Privacy-first          | ไม่ Upload Asset ไปยัง Server                  |
| Non-destructive        | รักษาภาพต้นฉบับไว้เสมอ                         |
| Game-engine Agnostic   | ไม่ผูกกับ Game Engine ใดโดยเฉพาะ               |
| AI-friendly            | รองรับภาพที่สร้างจาก AI แต่ไม่จำเป็นต้องใช้ AI |
| Progressive Complexity | มือใหม่ใช้งานง่าย ผู้ใช้ขั้นสูงปรับแต่งได้     |
| Portable               | สามารถ Export Project เพื่อย้ายเครื่องได้      |
| Lightweight            | ควบคุมการใช้ Memory และ CPU                    |
| Accessible             | ไม่ต้องสมัครสมาชิกหรือติดตั้งโปรแกรม           |

## Non-goals

สิ่งที่ผมเสนอว่ายังไม่ควรอยู่ในขอบเขตผลิตภัณฑ์ช่วงแรก

- Full-featured Drawing Editor
- AI Image Generation
- 3D Model Editor
- Skeletal Animation & Rigging
- Game Engine
- Cloud Synchronization
- Real-time Collaboration
- Asset Marketplace

## Success Metrics

เป้าหมายสำหรับประเมินผลิตภัณฑ์เมื่อเริ่มพัฒนา MVP โดยตัวเลขเหล่านี้เป็นเป้าหมายที่เสนอ ไม่ใช่ผลทดสอบจริง

| Metric                       | Initial Target                     |
| ---------------------------- | ---------------------------------- |
| Time to First Animation      | ภายใน 60 วินาที                    |
| Import-to-Export Workflow    | ภายใน 3 นาที สำหรับงานทั่วไป       |
| Animation Preview            | รองรับสูงสุดอย่างน้อย 60 FPS       |
| Server-side Asset Processing | 0%                                 |
| Local Workspace Capacity     | สูงสุด 888 MB ภายใต้ Browser Quota |
| Original Image Preservation  | 100%                               |
| Account Requirement          | 0                                  |

## กลุ่มผู้ใช้งานหลัก

เน้น AI-generated Sprite, เน้น Game Developer ทั่วไป

# Product Requirements & Feature Scope

## Functional Requirements

| ID   | Feature                          | Priority |
| ---- | -------------------------------- | -------- |
| PM01 | Create / Rename / Delete Project | P0       |
| PM02 | Project Thumbnail                | P0       |
| PM03 | Auto-save                        | P0       |
| PM04 | Recent Projects                  | P0       |
| PM05 | Import / Export Project          | P0       |
| PM06 | Duplicate Project                | P1       |
| PM07 | Project Search & Sort            | P1       |
| PM08 | Project Tags                     | P2       |
| PM09 | Project Templates                | P2       |
| PM10 | Version History                  | P3       |

## Asset Management

| ID   | Feature                     | Priority |
| ---- | --------------------------- | -------- |
| AM01 | Import PNG, JPEG, WebP      | P0       |
| AM02 | Drag & Drop                 | P0       |
| AM03 | Multiple Image Import       | P0       |
| AM04 | Asset Library               | P0       |
| AM05 | Preserve Original Image     | P0       |
| AM06 | Image Information           | P0       |
| AM07 | Rename / Duplicate / Delete | P0       |
| AM08 | Paste Image from Clipboard  | P1       |
| AM09 | Import Animated GIF         | P1       |
| AM10 | Asset Folders & Tags        | P2       |
| AM11 | Duplicate Image Detection   | P2       |
| AM12 | Import Animated WebP / APNG | P2       |

## Sprite Slicer

เป็นหนึ่งใน Core Features ที่สำคัญที่สุดของ Mindsprite โดยต้องรองรับทั้ง Sprite Sheet ที่มี Grid สมบูรณ์และภาพที่จัดเรียงไม่สม่ำเสมอ

![1797013543892](image/REQUIREMENTS/1797013543892.png)

| ID   | Feature                             | Priority |
| ---- | ----------------------------------- | -------- |
| SS01 | Slice by Rows & Columns             | P0       |
| SS02 | Slice by Frame Width & Height       | P0       |
| SS03 | Grid Margin & Spacing               | P0       |
| SS04 | Manual Rectangle Selection          | P0       |
| SS05 | Move / Resize Slice Region          | P0       |
| SS06 | Auto-detect Transparent Regions     | P0       |
| SS07 | Skip Empty Frames                   | P0       |
| SS08 | Custom Horizontal / Vertical Guides | P1       |
| SS09 | Auto-detect Solid Background        | P1       |
| SS10 | Batch Slicing                       | P1       |
| SS11 | Polygon Selection                   | P2       |
| SS12 | Smart Sprite Detection              | P3       |

## Image Editor

| ID   | Feature                            | Priority |
| ---- | ---------------------------------- | -------- |
| IE01 | Crop                               | P0       |
| IE02 | Resize                             | P0       |
| IE03 | Flip Horizontal / Vertical         | P0       |
| IE04 | Rotate                             | P0       |
| IE05 | Remove Solid-color Background      | P0       |
| IE06 | Background Removal Tolerance       | P0       |
| IE07 | Eraser                             | P1       |
| IE08 | Color Picker                       | P1       |
| IE09 | Restore Erased Area                | P1       |
| IE10 | Trim Transparent Pixels            | P1       |
| IE11 | Replace Color                      | P2       |
| IE12 | Outline / Stroke                   | P2       |
| IE13 | Brightness / Contrast / Saturation | P2       |
| IE14 | Color Palette Extraction           | P2       |
| IE15 | Local AI Background Removal        | P3       |

![1797013591937](image/REQUIREMENTS/1797013591937.png)

## Frame Editor

แก้ปัญหา Animation กระตุกจากตำแหน่งตัวละครที่ไม่สม่ำเสมอ ซึ่งเป็นฟีเจอร์ที่ผมให้ความสำคัญมากพอ ๆ กับ Sprite Slicer

![1797013622134](image/REQUIREMENTS/1797013622134.png)

| ID   | Feature                     | Priority |
| ---- | --------------------------- | -------- |
| FE01 | Individual Frame Selection  | P0       |
| FE02 | Reorder Frames              | P0       |
| FE03 | Delete / Duplicate Frame    | P0       |
| FE04 | Normalize Frame Canvas Size | P0       |
| FE05 | Center / Bottom Alignment   | P0       |
| FE06 | Manual Frame Offset (X/Y)   | P0       |
| FE07 | Batch Frame Alignment       | P0       |
| FE08 | Multi-select Frames         | P1       |
| FE09 | Custom Pivot Point          | P1       |
| FE10 | Onion Skin                  | P1       |
| FE11 | Frame Padding               | P1       |
| FE12 | Automatic Anchor Detection  | P2       |
| FE13 | Hitbox / Hurtbox Editor     | P3       |

## Animation Editor

สร้าง Animation จาก Frame ที่เตรียมไว้ รองรับหลาย Action และหลาย Direction ภายใน Asset เดียวกัน

| ID   | Feature                    | Priority |
| ---- | -------------------------- | -------- |
| AE01 | Create Multiple Animations | P0       |
| AE02 | Play / Pause / Stop        | P0       |
| AE03 | Previous / Next Frame      | P0       |
| AE04 | Adjustable FPS (1–60)      | P0       |
| AE05 | Custom Frame Sequence      | P0       |
| AE06 | Loop / Once / Ping-pong    | P0       |
| AE07 | Animation Name             | P0       |
| AE08 | Animation Direction        | P0       |
| AE09 | Individual Frame Duration  | P1       |
| AE10 | Timeline Editor            | P1       |
| AE11 | Animation Presets          | P1       |
| AE12 | Animation Events           | P2       |
| AE13 | Animation Transitions      | P2       |
| AE14 | Animation State Machine    | P3       |

![1797013656425](image/REQUIREMENTS/1797013656425.png)

| ID   | Feature                    | Priority |
| ---- | -------------------------- | -------- |
| AE01 | Create Multiple Animations | P0       |
| AE02 | Play / Pause / Stop        | P0       |
| AE03 | Previous / Next Frame      | P0       |
| AE04 | Adjustable FPS (1–60)      | P0       |
| AE05 | Custom Frame Sequence      | P0       |
| AE06 | Loop / Once / Ping-pong    | P0       |
| AE07 | Animation Name             | P0       |
| AE08 | Animation Direction        | P0       |
| AE09 | Individual Frame Duration  | P1       |
| AE10 | Timeline Editor            | P1       |
| AE11 | Animation Presets          | P1       |
| AE12 | Animation Events           | P2       |
| AE13 | Animation Transitions      | P2       |
| AE14 | Animation State Machine    | P3       |

## Animation Playground

พื้นที่สำหรับทดสอบ Sprite ในสภาพแวดล้อมจำลอง ก่อนนำไปใช้กับเกมจริง

![1797013707909](image/REQUIREMENTS/1797013707909.png)Sprite Sheet Builder

| ID   | Feature                         | Priority |
| ---- | ------------------------------- | -------- |
| AP01 | Static Animation Preview        | P0       |
| AP02 | Zoom & Pan                      | P0       |
| AP03 | Checkerboard / Solid Background | P0       |
| AP04 | Keyboard Movement (WASD)        | P1       |
| AP05 | 4-direction Movement            | P1       |
| AP06 | Idle / Walk / Run Switching     | P1       |
| AP07 | Custom Background Image         | P1       |
| AP08 | Movement Speed Control          | P1       |
| AP09 | 8-direction Movement            | P2       |
| AP10 | Attack / Skill Testing          | P2       |
| AP11 | Multiple Sprite Preview         | P2       |
| AP12 | Hitbox Visualization            | P3       |

## Sprite Sheet Builder

นอกจากตัด Sprite Sheet แล้ว ต้องสามารถนำ Frame กลับมาประกอบเป็น Sprite Sheet ใหม่ที่มีมาตรฐานได้ด้วย

![1797013745661](image/REQUIREMENTS/1797013745661.png)

| ID   | Feature                     | Priority |
| ---- | --------------------------- | -------- |
| SB01 | Generate Uniform Grid       | P0       |
| SB02 | Custom Rows & Columns       | P0       |
| SB03 | Custom Cell Dimensions      | P0       |
| SB04 | Padding & Spacing           | P0       |
| SB05 | Transparent Background      | P0       |
| SB06 | Horizontal / Vertical Strip | P0       |
| SB07 | Group by Action / Direction | P1       |
| SB08 | Power-of-two Dimensions     | P1       |
| SB09 | Maximum Texture Size        | P1       |
| SB10 | Automatic Texture Packing   | P2       |
| SB11 | Multiple Texture Atlases    | P2       |
| SB12 | Edge Extrusion              | P2       |

## Export Center

ออกแบบให้รองรับ Export หลายรูปแบบตั้งแต่ระดับ Architecture แม้จะยังไม่ได้ Implement ทุก Format ใน MVP

| Export Format            | Use Case                   | Priority |
| ------------------------ | -------------------------- | -------- |
| PNG                      | Individual Frame           | P0       |
| PNG Sprite Sheet         | Game Asset                 | P0       |
| ZIP                      | Multiple Frames            | P0       |
| GIF                      | Animation Preview          | P0       |
| JSON                     | Frame & Animation Metadata | P0       |
| Project Archive          | Backup / Restore           | P0       |
| WebP                     | Optimized Image            | P1       |
| Animated WebP            | Web Animation              | P1       |
| APNG                     | Transparent Animation      | P1       |
| CSS Sprite               | Web Development            | P2       |
| Godot Resource           | Godot Integration          | P2       |
| Unity Metadata           | Unity Integration          | P2       |
| Aseprite-compatible JSON | External Tools             | P2       |
| Lottie                   | Limited Raster Animation   | P3       |

## Storage & Settings

| ID   | Feature                     | Priority |
| ---- | --------------------------- | -------- |
| ST01 | Local Persistent Storage    | P0       |
| ST02 | 888 MB Application Limit    | P0       |
| ST03 | Storage Usage Indicator     | P0       |
| ST04 | Storage Quota Validation    | P0       |
| ST05 | Project Backup & Restore    | P0       |
| ST06 | Clear Project Data          | P0       |
| ST07 | Light / Dark / System Theme | P0       |
| ST08 | Default Export Settings     | P1       |
| ST09 | Offline Support             | P1       |
| ST10 | Keyboard Shortcut Settings  | P1       |
| ST11 | Storage Cleanup             | P1       |
| ST12 | Multi-language UI           | P2       |

888 MB จะเป็น Application-level Limit สำหรับข้อมูลถาวรรวมทุก Project ไม่ใช่ RAM Limit และไม่ใช่ขนาดไฟล์สูงสุดที่สามารถเปิดได้ โดยต้องตรวจสอบ Browser Quota จริงเพิ่มเติมด้วย

## Conceptual Data Structure

![]()![1797013891637](image/REQUIREMENTS/1797013891637.png)

## Non-functional Requirements

| Category        | Requirement                                                       |
| --------------- | ----------------------------------------------------------------- |
| Privacy         | ไม่ส่งภาพหรือข้อมูล Project ไปยัง Server                          |
| Performance     | การประมวลผลภาพขนาดใหญ่ไม่ควรทำให้ UI ค้าง                         |
| Responsiveness  | Desktop-first และรองรับ Tablet ตามความเหมาะสม                     |
| Compatibility   | Chrome, Edge, Firefox, Safari                                     |
| Image Quality   | รักษา Alpha Channel และคุณภาพภาพต้นฉบับ                           |
| Data Integrity  | การแก้ไขไม่ทำลาย Original Asset                                   |
| Reliability     | Auto-save และกู้คืนงานล่าสุดเมื่อเกิดข้อผิดพลาด                   |
| Usability       | Undo / Redo สำหรับการแก้ไขสำคัญ                                   |
| Accessibility   | Keyboard Navigation และ Shortcut                                  |
| Portability     | Export Project เพื่อย้าย Browser หรือเครื่องได้                   |
| Security        | ตรวจสอบไฟล์นำเข้าและจำกัด Resource Usage                          |
| Offline         | รองรับการทำงานโดยไม่เชื่อมต่อ Internet หลังโหลดแอปพร้อมใช้งานแล้ว |
| Maintainability | แยก Image Processing, Animation และ Export ออกจาก UI              |

## Proposed Technical Limits

| Resource                        | Initial Target              |
| ------------------------------- | --------------------------- |
| Local Storage                   | 888 MB (Lucky Number)       |
| Maximum Source Image Dimensions | 8192 × 8192 px              |
| Maximum Single Import File      | 50 MB                       |
| Frames per Animation            | 256                         |
| Frames per Sprite Sheet         | 1024                        |
| Animation FPS                   | 1–60                        |
| Preview Zoom                    | 10–1600%                    |
| Undo / Redo History             | 50 operations               |
| Animation Directions            | 1 / 4 / 8 / Custom          |
| Project Count                   | ไม่จำกัดภายใน Storage Limit |

## MVP Acceptance Criteria

[ ] สร้าง Project และนำเข้า Sprite Sheet ได้

[ ] ตัดเฟรมแบบ Grid, Manual และ Auto Detection ได้

[ ] ลบพื้นหลังสีทึบและรักษาความโปร่งใสได้

[ ] ปรับขนาดเฟรมและจัดตำแหน่งตัวละครได้

[ ] สร้าง Animation จากเฟรมที่เลือกได้

[ ] ปรับ FPS, Loop และ Frame Sequence ได้

[ ] สร้าง Sprite Sheet ใหม่จาก Animation ได้

[ ] Export PNG, GIF, ZIP และ JSON ได้

[ ] ปิด Browser แล้วกลับมาทำงานต่อได้เมื่อข้อมูลยังอยู่

[ ] Backup และ Restore Project ได้

[ ] ควบคุมพื้นที่จัดเก็บไม่เกิน 888 MB

[ ] ไม่มีการส่ง Asset ไปประมวลผลบน Server

# Technical Research & Tech Stack

แนะนำให้ใช้ Client-side Architecture แบบ Static Web Application โดยให้ Browser รับผิดชอบการประมวลผลภาพ Animation การจัดเก็บข้อมูล และการ Export ทั้งหมด

## Tech Stack

| Category              | Technology                    |
| --------------------- | ----------------------------- |
| Language              | TypeScript                    |
| Frontend              | React + Vite                  |
| Styling               | Tailwind CSS v4               |
| UI Components         | shadcn/ui + Radix UI          |
| Icons                 | Lucide React                  |
| Routing               | React Router                  |
| State Management      | Zustand                       |
| Canvas Interaction    | Konva.js + React Konva        |
| Image Processing      | Canvas API + ImageData        |
| Background Processing | Web Workers + OffscreenCanvas |
| Local Database        | IndexedDB + Dexie.js          |
| Validation            | Zod                           |
| Drag & Drop           | dnd-kit                       |
| Animation Playback    | requestAnimationFrame         |
| ZIP Export            | fflate                        |
| GIF Export            | gifenc                        |
| Testing               | Vitest + Playwright           |
| Package Manager       | pnpm                          |
| Deployment            | GitHub Pages                  |
| CI/CD                 | GitHub Actions                |
| Offline Support       | vite-plugin-pwa               |

## Rendering Engine — ส่วนสำคัญที่สุด

Konva.js + Native Canvas API โดยแยกหน้าที่ให้ชัดเจน ไม่ให้ Processing Engine ผูกติดกับ UI Library

## Image Processing

| Feature            | Recommended Approach                 |
| ------------------ | ------------------------------------ |
| Grid Slicing       | Canvas`<span>drawImage()</span>`     |
| Manual Slicing     | Konva + Canvas API                   |
| Auto Slice         | Alpha Channel + Connected Components |
| Background Removal | Color Threshold + Flood Fill         |
| Crop / Resize      | Canvas API                           |
| Flip / Rotate      | Canvas Transform                     |
| Trim Transparency  | Alpha Bounding Box                   |
| Frame Alignment    | Bounding Box + Anchor Offset         |
| Eraser             | Alpha Mask / Canvas Compositing      |
| Pixel Art Scaling  | Nearest Neighbor                     |
| Smooth Scaling     | Canvas Image Smoothing               |
| Texture Packing    | MaxRects Algorithm (ภายหลัง)         |

## Local Storage Architecture

แนะนำ IndexedDB + Dexie.js เป็นหลัก

## Performance & Memory Management

ควรให้ความสำคัญตั้งแต่เริ่มพัฒนา เพราะขนาดไฟล์ภาพกับ Memory ที่ใช้ประมวลผลแตกต่างกันมาก

| Technique            | Purpose                          |
| -------------------- | -------------------------------- |
| Web Workers          | ประมวลผลภาพโดยไม่ทำให้ UI ค้าง   |
| OffscreenCanvas      | ประมวลผล Canvas ภายใน Worker     |
| Transferable Objects | ลดการ Copy Buffer ระหว่าง Thread |
| ImageBitmap          | Decode และจัดการภาพ              |
| Lazy Loading         | โหลดเฉพาะ Asset ที่ใช้งาน        |
| Thumbnail Cache      | ลดการ Decode ภาพขนาดใหญ่ซ้ำ      |
| Virtualization       | แสดง Frame จำนวนมาก              |
| Resource Cleanup     | คืน Memory เมื่อเลิกใช้งาน       |
| Operation-based Undo | ลดการเก็บ Image Snapshot ทั้งภาพ |

## Animation Engine

แนะนำให้สร้าง Animation Engine ขนาดเล็กเอง เพราะ Requirement เป็น Frame-based Animation ไม่จำเป็นต้องใช้ Animation Framework ขนาดใหญ่

| Technology            | Responsibility       |
| --------------------- | -------------------- |
| requestAnimationFrame | Playback Loop        |
| performance.now()     | Timing               |
| Canvas API            | Render Current Frame |
| Zustand               | Playback Settings    |
| Keyboard Events       | Playground Controls  |

## Export Dependencies

| Format          | Library / Technology                                                 |
| --------------- | -------------------------------------------------------------------- |
| PNG             | Native Canvas API                                                    |
| JPEG            | Native Canvas API                                                    |
| WebP            | Native Canvas API (ตาม Browser Support)                              |
| GIF             | [gifenc](https://github.com/mattdesl/gifenc?utm_source=chatgpt.com)  |
| ZIP             | [fflate](https://github.com/101arrowz/fflate?utm_source=chatgpt.com) |
| JSON            | Native JSON API                                                      |
| Project Archive | fflate + JSON Manifest                                               |

## Recommended Dependencies

react / react-dom, react-router, konva / react-konva, zustand, dexie / dexie-react-hooks, zod, @dnd-kit/core / sortable, fflate, gifenc

TypeScript · Vite · Tailwind CSS · ESLint · Prettier · Vitest · Testing Library · Playwright for Development Dependencies

Comlink · TanStack Virtual · vite-plugin-pwa · Motion · PixiJS for Optional Dependencies

## Testing Strategy

เพิ่ม Test ที่สำคัญพอ ส่วนไหนให้ User Test เอง Handoff ให้ User

## Deployment

| Service          | Technology     |
| ---------------- | -------------- |
| Hosting          | GitHub Pages   |
| Database         | IndexedDB      |
| Image Storage    | User's Browser |
| Image Processing | Client-side    |
| CI/CD            | GitHub Actions |
| Authentication   | None           |
| External API     | None           |

## Technical Decisions Summary

| Technology                | Decision            |
| ------------------------- | ------------------- |
| React + Vite + TypeScript | Adopt               |
| Tailwind v4 + shadcn/ui   | Adopt               |
| Konva.js                  | Adopt               |
| Native Canvas API         | Adopt               |
| IndexedDB + Dexie         | Adopt               |
| Web Workers               | Adopt               |
| OffscreenCanvas           | Adopt with fallback |
| Custom Animation Engine   | Adopt               |
| fflate + gifenc           | Adopt               |
| PWA                       | Planned             |
| OPFS                      | Evaluate later      |
| PixiJS                    | Evaluate later      |

# System Architecture

ใช้ Modular Client-side Architecture + Independent Processing Engines

## High-level Architecture

![1797014683448](image/REQUIREMENTS/1797014683448.png)

## Project Folder Structure

```
mindsprite/
├── .github/
├── docs/
│   ├── architecture/
│   ├── requirements/
│   └── adr/
├── public/
├── src/
│   ├── app/
│   │   ├── providers/
│   │   ├── router/
│   │   └── layouts/
│   │
│   ├── pages/
│   │   ├── landing/
│   │   ├── dashboard/
│   │   ├── workspace/
│   │   └── settings/
│   │
│   ├── features/
│   │   ├── projects/
│   │   ├── assets/
│   │   ├── slicer/
│   │   ├── image-editor/
│   │   ├── frame-editor/
│   │   ├── animation/
│   │   ├── playground/
│   │   ├── sprite-builder/
│   │   ├── export/
│   │   └── storage/
│   │
│   ├── core/
│   │   ├── models/
│   │   ├── canvas/
│   │   ├── image/
│   │   ├── sprite/
│   │   ├── animation/
│   │   ├── atlas/
│   │   ├── export/
│   │   └── history/
│   │
│   ├── infrastructure/
│   │   ├── database/
│   │   ├── repositories/
│   │   ├── workers/
│   │   └── browser/
│   │
│   ├── shared/
│   │   ├── components/
│   │   ├── hooks/
│   │   ├── utils/
│   │   ├── constants/
│   │   └── types/
│   │
│   ├── styles/
│   └── main.tsx
│
├── tests/
│   ├── fixtures/
│   ├── integration/
│   ├── e2e/
│   └── benchmarks/
├── AGENTS.md
├── README.md
└── package.json
```

## Core Engine Responsibilities

| Engine           | Responsibility                           |
| ---------------- | ---------------------------------------- |
| Canvas Engine    | Selection, Transform, Zoom, Pan, Guides  |
| Image Engine     | Crop, Resize, Eraser, Background Removal |
| Sprite Engine    | Grid Slice, Auto Slice, Frame Alignment  |
| Animation Engine | Playback, Timing, Direction, Sequence    |
| Atlas Engine     | Sprite Sheet Generation, Texture Packing |
| Export Engine    | PNG, GIF, JSON, ZIP Encoding             |
| History Engine   | Commands, Undo, Redo                     |

## Domain Model

![1797014758278](image/REQUIREMENTS/1797014758278.png)

| Entity           | ข้อมูลหลัก                                     |
| ---------------- | ---------------------------------------------- |
| Project          | ID, Name, Thumbnail, CreatedAt, UpdatedAt      |
| SourceAsset      | Blob Reference, Dimensions, MIME Type, Size    |
| SpriteCollection | Name, Project ID, Frame References             |
| Frame            | Source Asset ID, Source Rect, Transform, Pivot |
| Animation        | Collection ID, Name, Direction, FPS, Loop Mode |
| AnimationFrame   | Frame ID, Order, Duration                      |
| ExportPreset     | Format, Resolution, Padding, Naming            |
| EditOperation    | Operation Type, Parameters                     |
| Settings         | Theme, Preferences, Storage Configuration      |

## Worker Job Types

```
type WorkerJobType =
  | "image:resize"
  | "image:remove-background"
  | "sprite:auto-slice"
  | "sprite:align"
  | "atlas:generate"
  | "export:gif"
  | "export:zip";
```

## Undo / Redo Architecture

```
interface EditorCommand {
  id: string;
  label: string;

  execute(): Promise<void>;
  undo(): Promise<void>;
}
```

## Animation Architecture

```
interface SpriteAnimation {
  id: string;
  collectionId: string;
  name: string;
  direction: string;
  fps: number;
  loopMode: "loop" | "once" | "ping-pong";

  frames: {
    frameId: string;
    durationMs?: number;
  }[];
}
```

## Architecture Decision Records (ADR)

| ADR     | Decision                              |
| ------- | ------------------------------------- |
| ADR-001 | Client-side Only Architecture         |
| ADR-002 | Modular Feature-based Structure       |
| ADR-003 | Konva + Independent Canvas Processing |
| ADR-004 | IndexedDB with 888 MB Storage Limit   |
| ADR-005 | Non-destructive Image Editing         |
| ADR-006 | Reference-based Frame Model           |
| ADR-007 | Web Worker Processing                 |
| ADR-008 | Command-based Undo / Redo             |
| ADR-009 | Extensible Export Adapters            |
| ADR-010 | Versioned Project Archive             |
| ADR-011 | Memory Budget & Resource Lifecycle    |

## Architecture Summary

| Principle          | Decision                                   |
| ------------------ | ------------------------------------------ |
| Architecture Style | Modular Client-side                        |
| Backend            | None                                       |
| Processing         | Independent Core Engines                   |
| Persistence        | IndexedDB + Dexie                          |
| Editing            | Non-destructive                            |
| State              | Feature-based Zustand Stores               |
| Background Tasks   | Web Workers                                |
| Undo / Redo        | Command Pattern                            |
| Export             | Adapter Pattern                            |
| Backup             | Versioned`<span>.mindsprite</span>`Archive |
| Extensibility      | Modular Engines & Features                 |

# Information Architecture & User Flow

## Sitemap & Routing

```
Mindsprite
├── Landing Page
├── Dashboard
│   ├── All Projects
│   ├── Recent Projects
│   └── Create / Import Project
├── Workspace
│   ├── Assets
│   ├── Sprite Slicer
│   ├── Image Editor
│   ├── Frame Editor
│   ├── Animation Editor
│   ├── Playground
│   ├── Sprite Sheet Builder
│   └── Export Center
├── Settings
│   ├── General
│   ├── Appearance
│   ├── Storage
│   └── Keyboard Shortcuts
├── Documentation
└── About
```

| Route                        | Purpose               |
| ---------------------------- | --------------------- |
| `/`                          | Landing Page          |
| `/projects`                  | Project Dashboard     |
| `/projects/:projectId`       | Project Workspace     |
| `/projects/:projectId/:mode` | Workspace Editor Mode |
| `/settings`                  | Application Settings  |
| `/docs`                      | Documentation         |
| `/about`                     | About Mindsprite      |

ไม่แนะนำให้แยกทุกเครื่องมือเป็นหน้าอิสระ เพราะทั้งหมดใช้ Project Context และ Asset ร่วมกัน

## Workspace Layout

![1797015099784](image/REQUIREMENTS/1797015099784.png)

| Area            | Responsibility                               |
| --------------- | -------------------------------------------- |
| Top Bar         | Project Name, Save Status, Undo/Redo, Export |
| Mode Navigation | สลับเครื่องมือภายใน Workspace                |
| Left Sidebar    | Assets, Collections, Animations              |
| Toolbar         | เครื่องมือสำหรับ Editor Mode ปัจจุบัน        |
| Main Canvas     | พื้นที่ทำงานหลัก                             |
| Right Inspector | Properties และ Tool Settings                 |
| Bottom Panel    | Frames, Timeline, Playback Controls          |
| Status Bar      | Storage, Dimensions, Zoom, Processing Status |

## Primary User Flow

**Landing Page**

Start creating

**Project Dashboard**

Create / Open / Import Project

**Import Assets**

Drag & Drop Sprite Sheet

**Slice**

Grid / Auto / Manual

**Refine & Align**

Clean background and normalize frames

**Animate**

Sequence, FPS, Direction

**Preview & Test**

Animation Preview / Playground

**Export**

PNG / Sprite Sheet / GIF / ZIP / JSON

## Navigation & Interaction Rules

- สลับ Editor Mode โดยไม่สูญเสียข้อมูลที่กำลังแก้ไข
- Auto-save พร้อมแสดงสถานะ Saving, Saved หรือ Error
- จดจำ Editor Mode และ Workspace Layout ล่าสุดของแต่ละ Project
- รองรับ Keyboard Shortcuts สำหรับเครื่องมือหลัก
- รองรับ Context Menu สำหรับ Assets และ Frames
- ใช้ Inspector ตาม Context ของสิ่งที่เลือก
- ไม่แสดงเครื่องมือที่ไม่เกี่ยวข้องกับ Mode ปัจจุบัน
- มี Command Palette (Ctrl/Cmd + K) สำหรับเข้าถึงคำสั่งอย่างรวดเร็วในอนาคต

## Responsive Strategy

Mindsprite ควรเป็น Desktop-first ไม่ใช่ Mobile-first เนื่องจากเป็นเครื่องมือที่ต้องใช้พื้นที่ทำงานสูง

| Screen Width | Behavior                                |
| ------------ | --------------------------------------- |
| 1920px+      | Full Workspace                          |
| 1440–1919px  | Standard Workspace                      |
| 1024–1439px  | Collapsible Panels                      |
| 768–1023px   | Compact Workspace                       |
| Below 768px  | Dashboard, Preview และ Export ที่รองรับ |

# Design System

แนะนำ Design Direction แบบ Modern Professional Creative Tool โดยผสมความเรียบง่ายของ Linear, ความเป็น Workspace ของ Figma และความเป็น Game Development Tool ของ Aseprite

เน้นให้ Sprite และ Canvas เป็นจุดสนใจหลัก ส่วน UI ทำหน้าที่สนับสนุนการทำงาน ไม่แย่งความสนใจจาก Asset

### Color

@docs/design-system/colors.md

![1797015268737](image/REQUIREMENTS/1797015268737.png)

![1797015278453](image/REQUIREMENTS/1797015278453.png)

![1797015288449](image/REQUIREMENTS/1797015288449.png)

| Attribute        | Direction                     |
| ---------------- | ----------------------------- |
| Design Style     | Modern Professional / Minimal |
| Visual Identity  | Creative Developer Tool       |
| UI Density       | Compact                       |
| Default Theme    | Dark                          |
| Supported Themes | Dark / Light / System         |
| Border Radius    | Small–Medium                  |
| Shadows          | Minimal                       |
| Animation        | Subtle & Functional           |
| Layout           | Desktop-first                 |
| Accessibility    | WCAG 2.2 AA Target            |

Design Keywords: Precision, Creative, Focused, Lightweight, Professional.

## Typography

แนะนำใช้ Font เพียงสองตระกูล เพื่อลดความซับซ้อนและรักษาความสม่ำเสมอ

Inter, JetBrains Mono จาก [fonts.google.com](https://fonts.google.com/)

```
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:ital,opsz,wght@0,14..32,100..900;1,14..32,100..900&family=JetBrains+Mono:ital,wght@0,100..800;1,100..800&display=swap" rel="stylesheet">


.inter-<uniquifier> {
  font-family: "Inter", sans-serif;
  font-optical-sizing: auto;
  font-weight: <weight>;
  font-style: normal;
}


.jetbrains-mono-<uniquifier> {
  font-family: "JetBrains Mono", monospace;
  font-optical-sizing: auto;
  font-weight: <weight>;
  font-style: normal;
}
```

## Design Tokens

| Token Group       | Values                     |
| ----------------- | -------------------------- |
| Spacing           | 4, 8, 12, 16, 24, 32, 48px |
| Radius            | 4, 6, 8, 12px              |
| Border            | 1px                        |
| Icon Size         | 14, 16, 18, 20, 24px       |
| Control Height    | 28, 32, 36, 40px           |
| Transition        | 100, 150, 200ms            |
| Panel Width       | 240–320px                  |
| Toolbar Width     | 44–48px                    |
| Header Height     | 48–56px                    |
| Status Bar Height | 28–32px                    |

```
Token Naming

--background
--foreground
--surface
--surface-elevated
--muted
--muted-foreground
--border
--primary
--primary-foreground
--accent
--destructive
--ring

/* Editor-specific */
--canvas-background
--canvas-checker-light
--canvas-checker-dark
--editor-selection
--editor-guide
--editor-grid
--editor-pivot
--editor-slice-border
```

## Component Library

ใช้ shadcn/ui + Radix UI + Lucide React ตาม Tech Stack ที่กำหนดไว้ โดยไม่จำเป็นต้องสร้าง Standard Components ใหม่ทั้งหมด

### Component ที่ควรพัฒนาเองเพิ่มเติมจาก shadcn/ui

| Component      | Purpose                              |
| -------------- | ------------------------------------ |
| ToolButton     | เครื่องมือ Canvas พร้อม Shortcut     |
| NumericInput   | รองรับ px, %, FPS และ Drag-to-adjust |
| PropertyRow    | แสดง Label และ Control แบบ Inspector |
| DockPanel      | Resize / Collapse Panel              |
| FrameThumbnail | แสดงและเลือก Sprite Frame            |
| FrameTimeline  | จัดลำดับ Animation                   |
| CanvasViewport | Zoom, Pan, Grid                      |
| ColorSwatch    | เลือกสีและ Transparency              |
| PivotSelector  | กำหนด Anchor Point                   |
| StorageMeter   | แสดงพื้นที่ 888 MB                   |
| JobProgress    | Progress และ Cancellation            |
| ShortcutHint   | แสดง Keyboard Shortcut               |

## Canvas Design System

Canvas ควรมี Visual Language ของตัวเอง เพราะต้องแสดงข้อมูลหลายประเภทซ้อนบน Sprite : Checkerboard, Dark, Light

## Interaction & Motion

ไม่จำเป็นต้องใช้ Motion Library สำหรับทุก Interaction เพราะ Mindsprite ต้องให้ความสำคัญกับความเร็วในการทำงาน

| Interaction         | Duration    |
| ------------------- | ----------- |
| Button Hover        | 100ms       |
| Tooltip             | 300ms delay |
| Dropdown            | 120ms       |
| Panel Collapse      | 150ms       |
| Dialog              | 150–200ms   |
| Toast               | 200ms       |
| Canvas Manipulation | Immediate   |
| Frame Selection     | Immediate   |

## Design System Documentation

แนะนำจัดเก็บ Design System ภายใน Repository เพื่อให้ Coding Agent ใช้เป็น Source of Truth ร่วมกัน

```
docs/
└── design-system/
    ├── README.md
    ├── foundations.md
    ├── colors.md
    ├── typography.md
    ├── components.md
    ├── canvas.md
    └── interaction.md
```

# UI/UX Design

Professional Creative Workspace ที่เรียนรู้ได้ง่าย แต่มีเครื่องมือเพียงพอสำหรับ Game Developers

## Screen Inventory

| Screen               | Priority | Purpose                      |
| -------------------- | -------- | ---------------------------- |
| Landing Page         | P0       | แนะนำผลิตภัณฑ์และเริ่มใช้งาน |
| Project Dashboard    | P0       | จัดการ Projects              |
| Asset Library        | P0       | จัดการ Source Images         |
| Sprite Slicer        | P0       | ตัด Sprite Sheet             |
| Image Editor         | P0       | แก้ไขภาพพื้นฐาน              |
| Frame Editor         | P0       | จัดตำแหน่งและขนาด Frame      |
| Animation Editor     | P0       | สร้างและ Preview Animation   |
| Sprite Sheet Builder | P0       | ประกอบ Sprite Sheet          |
| Export Center        | P0       | ตั้งค่าและ Export            |
| Settings             | P0       | Preferences และ Storage      |
| Animation Playground | P1       | ทดสอบการเคลื่อนไหว           |
| Documentation        | P1       | คู่มือและ Keyboard Shortcuts |

## Landing Page

Landing Page ควรสื่อสารว่า Mindsprite ทำอะไรได้ภายในไม่กี่วินาที โดยไม่ต้องอ่านรายละเอียดจำนวนมาก

![1797015947052](image/REQUIREMENTS/1797015947052.png)

Section Structure: Navbar → Hero → Interactive Product Demo → Core Features → Privacy & Local Storage → Getting Started → Footer

## Project Dashboard

Dashboard ควรเน้นการกลับมาทำงานต่อและเริ่ม Project ใหม่ มากกว่าการแสดงสถิติที่ไม่จำเป็น

![1797015980564](image/REQUIREMENTS/1797015980564.png)

Project Card ควรแสดง Thumbnail, Project Name, Frame Count, Last Modified และ Context Menu สำหรับ Rename, Duplicate, Backup และ Delete

## Editor Workspace

![1797016002562](image/REQUIREMENTS/1797016002562.png)

## Editor-specific UX

| Editor           | UX ที่ควรให้ความสำคัญ                     |
| ---------------- | ----------------------------------------- |
| Asset Library    | Drag & Drop, Multi-select, Thumbnail View |
| Sprite Slicer    | Live Slice Preview ก่อน Apply             |
| Image Editor     | Before/After Comparison                   |
| Frame Editor     | Batch Alignment และ Ghost Overlay         |
| Animation Editor | Timeline, Playback, Drag Reorder          |
| Playground       | WASD, Direction Preview                   |
| Sprite Builder   | Live Sheet Preview และ Output Dimensions  |
| Export Center    | Format-specific Settings และ File Preview |

หลักสำคัญคือ Preview before Commit สำหรับ Operation ที่เปลี่ยนภาพหลายเฟรมพร้อมกัน เพื่อป้องกันการแก้ไขผิดพลาด

## Animation Editor

![1797016052054](image/REQUIREMENTS/1797016052054.png)

Animation Editor ควรมี Timeline ที่จัดลำดับเฟรมได้โดยตรง และแยก Animation Properties ออกจาก Frame Properties เพื่อไม่ให้ Inspector ซับซ้อนเกินไป

## Export Center

![1797016071193](image/REQUIREMENTS/1797016071193.png)

## Essential UX States

ไม่ควรออกแบบเฉพาะ Happy Path ต้องเตรียมสถานะเหล่านี้ตั้งแต่แรกด้วย

![1797016092162](image/REQUIREMENTS/1797016092162.png)

## Keyboard Shortcuts

| Action                | Shortcut             |
| --------------------- | -------------------- |
| Select Tool           | V                    |
| Hand / Pan            | H                    |
| Slice Tool            | S                    |
| Crop                  | C                    |
| Eraser                | E                    |
| Temporary Pan         | Hold Space           |
| Undo                  | Ctrl/Cmd + Z         |
| Redo                  | Ctrl/Cmd + Shift + Z |
| Select All            | Ctrl/Cmd + A         |
| Duplicate             | Ctrl/Cmd + D         |
| Export                | Ctrl/Cmd + Shift + E |
| Delete Selection      | Delete               |
| Cancel Operation      | Esc                  |
| Zoom In / Out         | + / −                |
| Fit Canvas            | F                    |
| Previous / Next Frame | Left / Right         |

Shortcut ต้องเป็น Context-aware และไม่ทำงานทับการพิมพ์ใน Input หรือ Textarea รวมถึงตรวจสอบ Shortcut ที่ชนกับ Browser ด้วย

## UX Guidelines

- Canvas-first: ให้พื้นที่ทำงานมากที่สุด ลดข้อความและองค์ประกอบตกแต่งที่ไม่จำเป็น
- Progressive Disclosure: ซ่อน Advanced Settings จนกว่าผู้ใช้ต้องการ
- Contextual Tools: แสดงเฉพาะเครื่องมือที่เกี่ยวข้องกับ Mode ปัจจุบัน
- Non-destructive: Preview, Undo และ Reset ได้
- Immediate Feedback: แสดงผลการปรับค่าโดยเร็ว
- Consistent Layout: ไม่ย้ายตำแหน่ง Panel เมื่อสลับ Mode
- Recoverable Errors: ทุก Error ควรบอกวิธีแก้ไข
- Minimal Friction: ไม่บังคับ Login, Wizard หรือ Confirmation ที่ไม่จำเป็น
