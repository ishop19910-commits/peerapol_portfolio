// Swarm Rebuild - Auto-Start & Scroll-Triggered Multiplayer Design Tool
(() => {
    const button = document.getElementById('rebuildButton');
    const BOTS_CONFIG = [
        { name: 'Peerapol', color: '#c46aff', tool: 'Select' },
        { name: 'Maya (UI)', color: '#38bdf8', tool: 'Frame' },
        { name: 'Ken (Type)', color: '#34d399', tool: 'Text' },
        { name: 'Nadia (Pen)', color: '#fbbf24', tool: 'Pen' },
        { name: 'Leo (Layout)', color: '#fb7185', tool: 'Alt+Drag' },
        { name: 'Aria (Grid)', color: '#a78bfa', tool: 'Guide' }
    ];

    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const lerp = (a, b, t) => a + (b - a) * t;

    let stage = null;
    let bots = [];
    let observer = null;
    let runToken = 0; // ป้องกันการทำงานซ้อนกันหากกดปุ่มรีเซ็ตใหม่
    let idleTimer = null;

    function ensureStageAndBots() {
        if (!stage) {
            stage = document.createElement('div');
            stage.id = 'swarm-stage';
            document.body.appendChild(stage);
        }
        if (bots.length === 0) {
            bots = BOTS_CONFIG.map((cfg) => {
                const el = document.createElement('div');
                el.className = 'swarm-bot';
                el.style.setProperty('--bot-color', cfg.color);
                el.innerHTML = `
                    <svg viewBox="0 0 24 24" fill="${cfg.color}" stroke="#090312" stroke-width="1.5">
                        <path d="M4 3L20 11.5L12.5 14L9.5 21L4 3Z"/>
                    </svg>
                    <div class="swarm-bot-label">
                        <span>${cfg.name}</span>
                        <span class="swarm-bot-tool">${cfg.tool}</span>
                    </div>
                `;
                stage.appendChild(el);
                const botObj = {
                    ...cfg,
                    el,
                    toolEl: el.querySelector('.swarm-bot-tool'),
                    x: Math.random() * window.innerWidth,
                    y: Math.random() * window.innerHeight,
                    setPos(x, y) {
                        this.x = x;
                        this.y = y;
                        this.el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
                    },
                    setTool(toolName) {
                        this.toolEl.textContent = toolName;
                    },
                    show() {
                        this.el.style.opacity = '1';
                    },
                    hide() {
                        this.el.style.opacity = '0';
                    }
                };
                botObj.setPos(botObj.x, botObj.y);
                return botObj;
            });
        }
        bots.forEach((b) => b.show());
        clearTimeout(idleTimer);
    }

    function scheduleBotsHide() {
        clearTimeout(idleTimer);
        idleTimer = setTimeout(() => {
            bots.forEach((b) => b.hide());
        }, 1200);
    }

    // เคลื่อนที่เคอร์เซอร์ไปยังตำแหน่งของ Element แบบอิงพิกัดหน้าจอปัจจุบัน (รองรับการ Scroll ตลอดเวลา)
    async function moveBotToElement(bot, targetEl, offsetX = 0, offsetY = 0, duration = 220, token) {
        if (!targetEl || token !== runToken) return;
        const startX = bot.x;
        const startY = bot.y;
        const startTime = performance.now();

        return new Promise((resolve) => {
            function step(now) {
                if (token !== runToken) return resolve();
                const rect = targetEl.getBoundingClientRect();
                const tx = Math.max(10, Math.min(window.innerWidth - 40, rect.left + offsetX));
                const ty = Math.max(10, Math.min(window.innerHeight - 30, rect.top + offsetY));
                const t = Math.min(1, (now - startTime) / duration);
                const ease = 1 - Math.pow(1 - t, 3);
                bot.setPos(lerp(startX, tx, ease), lerp(startY, ty, ease));
                if (t < 1) requestAnimationFrame(step);
                else resolve();
            }
            requestAnimationFrame(step);
        });
    }

    // 1. ลากเส้นไม้บรรทัด Ruler Guides
    async function drawGuide(bot, axis, targetEl, token) {
        if (!targetEl || token !== runToken) return;
        bot.setTool('Guide');
        const rect = targetEl.getBoundingClientRect();
        const guide = document.createElement('div');
        guide.className = axis === 'h' ? 'swarm-guide-h' : 'swarm-guide-v';
        const tag = document.createElement('span');
        tag.className = 'swarm-guide-tag';
        guide.appendChild(tag);
        stage.appendChild(guide);

        if (axis === 'h') {
            const y = Math.max(80, Math.min(window.innerHeight - 40, rect.top));
            tag.textContent = `${Math.round(rect.top + window.scrollY)}px`;
            tag.style.left = '14px';
            tag.style.top = '4px';
            guide.style.top = `${y}px`;
            await moveBotToElement(bot, targetEl, 40, 0, 200, token);
        } else {
            const x = Math.max(20, Math.min(window.innerWidth - 60, rect.left));
            tag.textContent = `${Math.round(rect.left)}px`;
            tag.style.top = '88px';
            tag.style.left = '6px';
            guide.style.left = `${x}px`;
            await moveBotToElement(bot, targetEl, 0, 20, 200, token);
        }

        setTimeout(() => {
            guide.style.opacity = '0';
            setTimeout(() => guide.remove(), 400);
        }, 1200);
    }

    // 2. ลากกรอบด้วย Crosshair + ป้ายขนาด Live Size Badge
    async function dragBox(bot, targetEl, duration = 300, token) {
        if (!targetEl || token !== runToken) return;
        const initRect = targetEl.getBoundingClientRect();
        if (initRect.width === 0 || initRect.height === 0) {
            targetEl.classList.remove('swarm-hidden');
            return;
        }

        bot.setTool('Frame +');
        await moveBotToElement(bot, targetEl, 0, 0, 140, token);
        if (token !== runToken) return;

        const marquee = document.createElement('div');
        marquee.className = 'swarm-marquee';
        marquee.style.setProperty('--c', bot.color);

        const badge = document.createElement('div');
        badge.className = 'swarm-size-badge';
        badge.style.setProperty('--c', bot.color);

        stage.appendChild(marquee);
        stage.appendChild(badge);

        const startTime = performance.now();
        await new Promise((resolve) => {
            function step(now) {
                if (token !== runToken) return resolve();
                const rect = targetEl.getBoundingClientRect();
                const t = Math.min(1, (now - startTime) / duration);
                const ease = 1 - Math.pow(1 - t, 3);
                const w = Math.max(4, Math.round(rect.width * ease));
                const h = Math.max(4, Math.round(rect.height * ease));

                marquee.style.left = `${rect.left}px`;
                marquee.style.top = `${rect.top}px`;
                marquee.style.width = `${w}px`;
                marquee.style.height = `${h}px`;

                badge.textContent = `${w} × ${h} px`;
                badge.style.left = `${rect.left + w}px`;
                badge.style.top = `${rect.top + h}px`;

                bot.setPos(
                    Math.min(window.innerWidth - 30, rect.left + w),
                    Math.min(window.innerHeight - 25, rect.top + h)
                );

                if (t < 1) requestAnimationFrame(step);
                else resolve();
            }
            requestAnimationFrame(step);
        });

        targetEl.classList.remove('swarm-hidden');
        targetEl.classList.add('swarm-snap-in');
        await wait(50);
        marquee.remove();
        badge.remove();
    }

    // 3. วาดเส้นขอบด้วย Pen Tool อิงตาม Element
    async function drawPenAcrossElement(bot, targetEl, position = 'bottom', token) {
        if (!targetEl || token !== runToken) return;
        bot.setTool('Pen');
        const initRect = targetEl.getBoundingClientRect();
        const offsetY = position === 'top' ? 0 : initRect.height;

        await moveBotToElement(bot, targetEl, 0, offsetY, 130, token);
        if (token !== runToken) return;

        const n1 = document.createElement('div');
        n1.className = 'swarm-pen-node';
        const line = document.createElement('div');
        line.className = 'swarm-pen-line';
        const n2 = document.createElement('div');
        n2.className = 'swarm-pen-node';

        stage.appendChild(n1);
        stage.appendChild(line);
        stage.appendChild(n2);

        const duration = 230;
        const startTime = performance.now();
        await new Promise((resolve) => {
            function step(now) {
                if (token !== runToken) return resolve();
                const rect = targetEl.getBoundingClientRect();
                const y = position === 'top' ? rect.top : rect.bottom;
                const t = Math.min(1, (now - startTime) / duration);
                const curW = rect.width * t;

                n1.style.left = `${rect.left}px`;
                n1.style.top = `${y}px`;

                line.style.left = `${rect.left}px`;
                line.style.top = `${y}px`;
                line.style.width = `${curW}px`;

                n2.style.left = `${rect.left + curW}px`;
                n2.style.top = `${y}px`;

                bot.setPos(rect.left + curW, y);
                if (t < 1) requestAnimationFrame(step);
                else resolve();
            }
            requestAnimationFrame(step);
        });

        await wait(60);
        n1.remove();
        n2.remove();
        line.remove();
    }

    // 4. พิมพ์ข้อความทีละตัวอักษรพร้อม Blinking Caret
    async function typeTextElement(bot, el, speedMs = 14, token) {
        if (!el || token !== runToken) return;
        const originalHTML = el.dataset.originalHtml || el.innerHTML;
        el.dataset.originalHtml = originalHTML;
        const plainText = el.textContent.replace(/\s+/g, ' ').trim();

        bot.setTool('Text T');
        await moveBotToElement(bot, el, 8, 12, 130, token);
        if (token !== runToken) return;

        el.classList.remove('swarm-hidden');
        el.textContent = '';

        const textNode = document.createTextNode('');
        const caret = document.createElement('span');
        caret.className = 'swarm-caret';
        caret.style.setProperty('--caret-color', bot.color);
        el.appendChild(textNode);
        el.appendChild(caret);

        const stepSize = plainText.length > 70 ? 4 : plainText.length > 35 ? 2 : 1;
        for (let i = 0; i <= plainText.length; i += stepSize) {
            if (token !== runToken) break;
            textNode.nodeValue = plainText.slice(0, i);
            const caretRect = caret.getBoundingClientRect();
            if (caretRect.left > 0 && caretRect.top > 0) {
                bot.setPos(
                    Math.min(window.innerWidth - 30, caretRect.left + 4),
                    Math.min(window.innerHeight - 25, caretRect.top + 8)
                );
            }
            await wait(speedMs);
        }

        el.innerHTML = originalHTML;
    }

    // 5. Option-Drag ลากก๊อปปี้จากชิ้นต้นแบบไปยังตำแหน่งถัดไป
    async function optionDragClone(bot, sourceEl, targetEl, token) {
        if (!sourceEl || !targetEl || token !== runToken) return;
        bot.setTool('⌥ Option+Drag');
        await moveBotToElement(bot, sourceEl, 20, 12, 120, token);
        if (token !== runToken) return;

        const ghost = document.createElement('div');
        ghost.className = 'swarm-ghost-clone';
        ghost.textContent = sourceEl.textContent.replace(/\s+/g, ' ').trim().slice(0, 22);

        const badge = document.createElement('div');
        badge.className = 'swarm-opt-badge';
        badge.textContent = '⌥ Duplicate';

        stage.appendChild(ghost);
        stage.appendChild(badge);

        const duration = 220;
        const startTime = performance.now();
        await new Promise((resolve) => {
            function step(now) {
                if (token !== runToken) return resolve();
                const sRect = sourceEl.getBoundingClientRect();
                const tRect = targetEl.getBoundingClientRect();
                const t = Math.min(1, (now - startTime) / duration);
                const ease = 1 - Math.pow(1 - t, 3);

                const cx = lerp(sRect.left, tRect.left, ease);
                const cy = lerp(sRect.top, tRect.top, ease);

                ghost.style.left = `${cx}px`;
                ghost.style.top = `${cy}px`;
                ghost.style.width = `${tRect.width}px`;
                ghost.style.height = `${Math.min(tRect.height, 140)}px`;

                badge.style.left = `${cx}px`;
                badge.style.top = `${cy}px`;

                bot.setPos(
                    Math.min(window.innerWidth - 30, cx + tRect.width * 0.4),
                    Math.min(window.innerHeight - 25, cy + 20)
                );

                if (t < 1) requestAnimationFrame(step);
                else resolve();
            }
            requestAnimationFrame(step);
        });

        ghost.remove();
        badge.remove();
        targetEl.classList.remove('swarm-hidden');
        targetEl.classList.add('swarm-snap-in');
    }

    // ตัวสร้างแต่ละ Section เมื่อเลื่อนหน้าจอมาถึง
    async function buildNavbarAndHero(token) {
        ensureStageAndBots();
        const navbar = document.querySelector('.navbar');
        const logo = document.querySelector('.logo');
        const menuLinks = Array.from(document.querySelectorAll('.menu a'));
        const navBtn = document.querySelector('.nav-btn');

        const smallTitle = document.querySelector('.small-title');
        const heroH1 = document.querySelector('.home-text h1');
        const heroH2 = document.querySelector('.home-text h2');
        const heroP = document.querySelector('.home-text > p');
        const heroBtns = Array.from(document.querySelectorAll('.home-buttons a'));
        const homeInfoItems = Array.from(document.querySelectorAll('.home-info > div'));
        const homeImageBox = document.querySelector('.home-image');
        const imageLabel = document.querySelector('.image-label');

        // ฝูงเคอร์เซอร์บินมารวมตัวกันรอบโลโก้ P.
        const logoRect = logo.getBoundingClientRect();
        const cx = logoRect.left + logoRect.width / 2;
        const cy = logoRect.top + logoRect.height / 2;

        await Promise.all(
            bots.map((bot, idx) => {
                const angle = (idx / bots.length) * Math.PI * 2;
                const radius = 36;
                const tx = cx + Math.cos(angle) * radius;
                const ty = cy + Math.sin(angle) * radius;
                const sx = bot.x;
                const sy = bot.y;
                const st = performance.now();
                return new Promise((resolve) => {
                    function step(now) {
                        if (token !== runToken) return resolve();
                        const t = Math.min(1, (now - st) / 340);
                        const ease = 1 - Math.pow(1 - t, 3);
                        bot.setPos(lerp(sx, tx, ease), lerp(sy, ty, ease));
                        if (t < 1) requestAnimationFrame(step);
                        else resolve();
                    }
                    requestAnimationFrame(step);
                });
            })
        );

        navbar.classList.remove('swarm-hidden');
        await Promise.all([
            drawPenAcrossElement(bots[3], navbar, 'bottom', token),
            typeTextElement(bots[0], logo, 35, token)
        ]);

        // ลากเส้น Guides
        await Promise.all([
            drawGuide(bots[5], 'v', heroH1, token),
            drawGuide(bots[5], 'h', heroH1, token)
        ]);

        // ทำงานพร้อมกัน: ลิงก์เมนู, กล่องรูป, ข้อความหลัก
        await Promise.all([
            (async () => {
                if (menuLinks.length > 0) {
                    menuLinks[0].classList.remove('swarm-hidden');
                    for (let i = 1; i < menuLinks.length; i++) {
                        await optionDragClone(bots[4], menuLinks[i - 1], menuLinks[i], token);
                    }
                }
                if (navBtn) await dragBox(bots[4], navBtn, 180, token);
            })(),
            (async () => {
                await dragBox(bots[1], homeImageBox, 380, token);
                if (imageLabel) await dragBox(bots[1], imageLabel, 160, token);
            })(),
            (async () => {
                await typeTextElement(bots[2], smallTitle, 12, token);
                await typeTextElement(bots[0], heroH1, 18, token);
                await typeTextElement(bots[2], heroH2, 14, token);
                await typeTextElement(bots[2], heroP, 8, token);
            })()
        ]);

        // ปุ่ม CTA และ Option-Drag การ์ด 01, 02, 03
        await Promise.all([
            (async () => {
                for (const btn of heroBtns) {
                    await dragBox(bots[1], btn, 170, token);
                }
            })(),
            (async () => {
                if (homeInfoItems.length > 0) {
                    await dragBox(bots[4], homeInfoItems[0], 160, token);
                    for (let i = 1; i < homeInfoItems.length; i++) {
                        await optionDragClone(bots[4], homeInfoItems[i - 1], homeInfoItems[i], token);
                    }
                }
            })()
        ]);

        scheduleBotsHide();
    }

    async function buildSectionOnScroll(section, token) {
        if (!section || section.dataset.swarmBuilt === 'true' || token !== runToken) return;
        section.dataset.swarmBuilt = 'true';
        ensureStageAndBots();

        section.classList.remove('swarm-hidden');

        // 1. Section About Me
        if (section.id === 'about') {
            const heading = section.querySelector('.section-heading h1');
            const sub = section.querySelector('.section-heading span');
            const img = section.querySelector('.about-image');
            const h2 = section.querySelector('.about-content h2');
            const ps = Array.from(section.querySelectorAll('.about-content p'));
            const infoRows = Array.from(section.querySelectorAll('.personal-info > div'));

            await drawGuide(bots[5], 'v', img, token);
            await Promise.all([
                (async () => {
                    if (sub) sub.classList.remove('swarm-hidden');
                    if (heading) await typeTextElement(bots[0], heading, 16, token);
                    await dragBox(bots[1], img, 340, token);
                })(),
                (async () => {
                    if (h2) await typeTextElement(bots[2], h2, 16, token);
                    for (const p of ps) {
                        await typeTextElement(bots[2], p, 8, token);
                    }
                    if (infoRows.length > 0) {
                        await dragBox(bots[4], infoRows[0], 150, token);
                        await drawPenAcrossElement(bots[3], infoRows[0], 'bottom', token);
                        for (let i = 1; i < infoRows.length; i++) {
                            await optionDragClone(bots[4], infoRows[i - 1], infoRows[i], token);
                        }
                    }
                })()
            ]);
        }
        // 2. Section Interests
        else if (section.classList.contains('interests')) {
            const heading = section.querySelector('.section-heading h1');
            const cards = Array.from(section.querySelectorAll('.interest-card'));

            if (heading) await typeTextElement(bots[0], heading, 16, token);
            if (cards.length > 0) {
                await drawPenAcrossElement(bots[3], cards[0], 'top', token);
                await dragBox(bots[1], cards[0], 240, token);
                for (let i = 1; i < cards.length; i++) {
                    await optionDragClone(bots[4], cards[i - 1], cards[i], token);
                    await drawPenAcrossElement(bots[3], cards[i], 'top', token);
                }
            }
        }
        // 3. Section Journey (Timeline)
        else if (section.id === 'journey') {
            const heading = section.querySelector('.section-heading h1');
            const items = Array.from(section.querySelectorAll('.timeline-item'));

            if (heading) await typeTextElement(bots[0], heading, 16, token);
            if (items.length > 0) {
                const firstImg = items[0].querySelector('img');
                const firstH2 = items[0].querySelector('h2');
                await dragBox(bots[1], firstImg, 260, token);
                items[0].classList.remove('swarm-hidden');
                if (firstH2) await typeTextElement(bots[2], firstH2, 14, token);

                for (let i = 1; i < items.length; i++) {
                    await optionDragClone(bots[4], items[i - 1], items[i], token);
                }
            }
        }
        // 4. Section Gallery
        else if (section.id === 'activity') {
            const heading = section.querySelector('.section-heading h1');
            const items = Array.from(section.querySelectorAll('.gallery-item'));

            if (heading) await typeTextElement(bots[0], heading, 16, token);
            if (items.length > 0) {
                await dragBox(bots[1], items[0], 220, token);
                await dragBox(bots[2], items[1], 220, token);
                for (let i = 2; i < items.length; i++) {
                    await optionDragClone(bots[4], items[i - 2], items[i], token);
                }
            }
        }
        // 5. Section Advice
        else if (section.id === 'advice') {
            const heading = section.querySelector('h1');
            const ps = Array.from(section.querySelectorAll('p'));
            const quote = section.querySelector('.advice-quote');

            if (heading) await typeTextElement(bots[0], heading, 16, token);
            for (const p of ps) {
                await typeTextElement(bots[2], p, 8, token);
            }
            if (quote) {
                await drawPenAcrossElement(bots[3], quote, 'top', token);
                await typeTextElement(bots[0], quote, 14, token);
                await drawPenAcrossElement(bots[3], quote, 'bottom', token);
            }
        }
        // 6. Closing & Footer
        else {
            const heading = section.querySelector('h1, h2');
            const children = Array.from(section.children);
            if (heading) await typeTextElement(bots[0], heading, 16, token);
            for (const child of children) {
                if (child !== heading) {
                    await dragBox(bots[1], child, 160, token);
                }
            }
        }

        // ปลดคลาส swarm-hidden ทั้งหมดใน Section นี้เผื่อมีชิ้นส่วนย่อยหลงเหลือ
        section.querySelectorAll('.swarm-hidden').forEach((el) => {
            el.classList.remove('swarm-hidden');
            el.classList.add('swarm-snap-in');
        });

        scheduleBotsHide();
    }

    function startSwarmExperience() {
        runToken += 1;
        const currentToken = runToken;

        if (observer) {
            observer.disconnect();
        }

        document.body.classList.add('swarm-canvas-mode');

        // ซ่อนชิ้นส่วนย่อยใน Hero Section
        const heroPieces = [
            document.querySelector('.navbar'),
            document.querySelector('.logo'),
            ...document.querySelectorAll('.menu a'),
            document.querySelector('.nav-btn'),
            document.querySelector('.small-title'),
            document.querySelector('.home-text h1'),
            document.querySelector('.home-text h2'),
            document.querySelector('.home-text > p'),
            ...document.querySelectorAll('.home-buttons a'),
            ...document.querySelectorAll('.home-info > div'),
            document.querySelector('.home-image'),
            document.querySelector('.image-label')
        ].filter(Boolean);

        heroPieces.forEach((el) => el.classList.add('swarm-hidden'));

        // ซ่อน Section ด้านล่างทั้งหมด รอจนกว่าผู้ใช้จะเลื่อนหน้าจอลงไปถึง
        const scrollSections = Array.from(document.querySelectorAll('.section, .closing, footer'));
        scrollSections.forEach((sec) => {
            sec.dataset.swarmBuilt = 'false';
            sec.classList.add('swarm-hidden');
            // ซ่อนชิ้นส่วนย่อยข้างในไว้ด้วย
            sec.querySelectorAll('h1, h2, p, img, .about-image, .personal-info > div, .interest-card, .timeline-item, .gallery-item, .advice-quote').forEach((child) => {
                child.classList.add('swarm-hidden');
            });
        });

        // ตั้งค่า IntersectionObserver ตรวจจับเมื่อเลื่อนหน้าจอลงมาถึงแต่ละ Section
        observer = new IntersectionObserver(
            (entries) => {
                entries.forEach((entry) => {
                    if (entry.isIntersecting) {
                        observer.unobserve(entry.target);
                        buildSectionOnScroll(entry.target, currentToken);
                    }
                });
            },
            {
                threshold: 0.12,
                rootMargin: '0px 0px -60px 0px'
            }
        );

        scrollSections.forEach((sec) => observer.observe(sec));

        // เริ่มสร้าง Navbar & Hero ทันทีที่เปิดเว็บ
        buildNavbarAndHero(currentToken);
    }

    // เริ่มทำงานทันทีเมื่อเปิดหน้าเว็บ (Auto-start)
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', startSwarmExperience);
    } else {
        startSwarmExperience();
    }

    // ปุ่มมุมขวาล่างสำหรับกดเล่นซ้ำอีกครั้ง
    if (button) {
        button.addEventListener('click', () => {
            window.scrollTo({ top: 0, behavior: 'smooth' });
            setTimeout(() => {
                startSwarmExperience();
            }, 350);
        });
    }
})();
