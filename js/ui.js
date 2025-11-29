export class UIManager {
    constructor() {
        this.miniMapCanvas = document.getElementById('mini-map');
        this.miniMapCtx = this.miniMapCanvas.getContext('2d');
        
        this.prompt = document.getElementById('interaction-prompt');
        this.hackBarBg = document.getElementById('hack-bar-bg');
        this.hackBarFill = document.getElementById('hack-bar-fill');
        
        this.storyLog = document.getElementById('story-log');
        this.logHistory = document.getElementById('log-history');
        
        this.objectives = {
            lasers: document.getElementById('obj-1'),
            nodes: document.getElementById('obj-2'),
            terminal: document.getElementById('obj-3')
        };
    }

    showInteraction(visible, text = "INTERACT") {
        this.prompt.style.opacity = visible ? 1 : 0;
        this.prompt.innerText = text;
    }

    updateHackProgress(percent) {
        if(percent > 0) {
            this.hackBarBg.style.display = 'block';
            this.hackBarFill.style.width = `${percent * 100}%`;
        } else {
            this.hackBarBg.style.display = 'none';
            this.hackBarFill.style.width = '0%';
        }
    }

    updateObjective(key, status, text) {
        const el = this.objectives[key];
        if(!el) return;
        if(status === 'completed') {
            el.classList.remove('active');
            el.classList.add('completed');
        } else if (status === 'active') {
            el.classList.add('active');
        }
        if(text) el.innerText = text;
    }

    log(message) {
        // Move current main message to history
        if(this.storyLog.innerText) {
            const old = document.createElement('div');
            old.innerText = this.storyLog.innerText;
            this.logHistory.prepend(old);
            // Keep history small
            if(this.logHistory.children.length > 3) this.logHistory.lastChild.remove();
        }
        // Set new message
        this.storyLog.innerText = message;
        this.storyLog.style.animation = 'none';
        this.storyLog.offsetHeight; /* trigger reflow */
        this.storyLog.style.animation = 'pulse 0.5s';
    }

    drawMiniMap(grid, playerPos, mazeSize, tileSize) {
        const size = 150;
        const ctx = this.miniMapCtx;
        ctx.clearRect(0,0,size,size);
        
        // Background
        ctx.fillStyle = 'rgba(0,10,20,0.8)';
        ctx.fillRect(0, 0, size, size);

        const scale = size / mazeSize;

        // Draw Grid
        for (let x = 0; x < mazeSize; x++) {
            for (let z = 0; z < mazeSize; z++) {
                if (grid[x][z] === 1) { // Wall
                    ctx.fillStyle = '#005577';
                    ctx.fillRect(x * scale, z * scale, scale, scale);
                } else if (grid[x][z] === 2) { // Laser Gate
                    ctx.fillStyle = '#ff0000';
                    ctx.fillRect(x * scale, z * scale, scale, scale);
                }
            }
        }

        // Draw Player
        const px = (playerPos.x / tileSize) * scale;
        const pz = (playerPos.z / tileSize) * scale;
        
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(px, pz, 2, 0, Math.PI*2); ctx.fill();
        
        // Radar Scan effect
        ctx.strokeStyle = 'rgba(0, 243, 255, 0.5)';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(px, pz, (Date.now() % 1000) / 20, 0, Math.PI*2); ctx.stroke();
    }
}