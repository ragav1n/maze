import * as THREE from 'three';

export class LevelManager {
    constructor(scene, tileSize) {
        this.scene = scene;
        this.tileSize = tileSize;
        this.mazeSize = 20;
        this.grid = []; 
        this.colliders = []; // Walls & Active Gates
        this.interactables = [];
        this.gates = [];
        
        this.collectedNodes = 0;
        this.isTerminalUnlocked = false;
        
        // Materials
        this.matWall = new THREE.MeshStandardMaterial({ 
            color: 0x111111, roughness: 0.2, metalness: 0.8,
            emissive: 0x00f3ff, emissiveIntensity: 0.1
        });
        this.matGate = new THREE.MeshBasicMaterial({ 
            color: 0xff0000, transparent: true, opacity: 0.6, side: THREE.DoubleSide 
        });
    }

    generate() {
        // 1. Environment
        this.createEnvironment();

        // 2. Initialize Empty Grid
        this.grid = Array(this.mazeSize).fill().map(() => Array(this.mazeSize).fill(0));

        // 3. Set Borders
        for(let i=0; i<this.mazeSize; i++) {
            this.grid[i][0] = 1; this.grid[i][this.mazeSize-1] = 1;
            this.grid[0][i] = 1; this.grid[this.mazeSize-1][i] = 1;
        }

        // 4. Place Internal Walls (Grid Based)
        for(let x=2; x<this.mazeSize-2; x+=2) {
            for(let z=2; z<this.mazeSize-2; z+=2) {
                if(Math.random() > 0.3) {
                    this.grid[x][z] = 1;
                    // Extend wall randomly to create hallways
                    if(Math.random() > 0.5) this.grid[x+1][z] = 1;
                    else this.grid[x][z+1] = 1;
                }
            }
        }
        
        // Clear Spawn Area (10,10)
        for(let x=8; x<=12; x++) for(let z=8; z<=12; z++) this.grid[x][z] = 0;

        // 5. Build Wall Meshes
        const boxGeo = new THREE.BoxGeometry(this.tileSize, 15, this.tileSize);
        for(let x=0; x<this.mazeSize; x++) {
            for(let z=0; z<this.mazeSize; z++) {
                if(this.grid[x][z] === 1) {
                    const wall = new THREE.Mesh(boxGeo, this.matWall);
                    wall.position.set(x*this.tileSize, 7.5, z*this.tileSize);
                    this.scene.add(wall);
                    this.colliders.push(wall);
                }
            }
        }

        // 6. Identify Valid Spawn Points (Strict Logic)
        const validSpots = [];
        for(let x=1; x<this.mazeSize-1; x++) {
            for(let z=1; z<this.mazeSize-1; z++) {
                if(this.grid[x][z] === 0) validSpots.push({x, z});
            }
        }

        // Helper to pick and remove a spot
        const pickSpot = () => {
            if(validSpots.length === 0) return {x:10, z:10};
            const idx = Math.floor(Math.random() * validSpots.length);
            return validSpots.splice(idx, 1)[0];
        };

        // 7. Spawn Puzzles
        // A. Laser Gates (Block a random spot)
        const gateSpot = pickSpot();
        this.createLaserGate(gateSpot.x, gateSpot.z);
        
        // B. Switch (Somewhere else)
        const switchSpot = pickSpot();
        this.createSwitch(switchSpot.x, switchSpot.z);

        // C. Nodes
        const c1 = 0xff0000, c2 = 0x00ff00, c3 = 0x0000ff;
        const s1 = pickSpot(); this.createNode(s1.x, s1.z, c1, "Encryption Key A");
        const s2 = pickSpot(); this.createNode(s2.x, s2.z, c2, "Encryption Key B");
        const s3 = pickSpot(); this.createNode(s3.x, s3.z, c3, "Encryption Key C");

        // D. Main Terminal (Center)
        this.createMainTerminal(10, 10);
    }

    createEnvironment() {
        // Floor
        const floor = new THREE.Mesh(new THREE.PlaneGeometry(1000, 1000), 
            new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.1, metalness: 0.8 }));
        floor.rotation.x = -Math.PI / 2;
        this.scene.add(floor);
        this.scene.add(new THREE.GridHelper(1000, 100, 0x003355, 0x001122));

        // Particles (Dust)
        const pGeo = new THREE.BufferGeometry();
        const pCount = 1000;
        const pPos = new Float32Array(pCount * 3);
        for(let i=0; i<pCount*3; i++) pPos[i] = (Math.random()-0.5)*400;
        pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
        const pMat = new THREE.PointsMaterial({color: 0x00f3ff, size: 0.5, transparent: true, opacity: 0.4});
        this.scene.add(new THREE.Points(pGeo, pMat));
    }

    createLaserGate(x, z) {
        const group = new THREE.Group();
        group.position.set(x*this.tileSize, 7.5, z*this.tileSize);
        
        // Visual Beams
        const geo = new THREE.PlaneGeometry(this.tileSize, 15);
        const mesh = new THREE.Mesh(geo, this.matGate);
        mesh.material.side = THREE.DoubleSide;
        group.add(mesh);

        // Physical Collider (Invisible box)
        const colGeo = new THREE.BoxGeometry(this.tileSize, 15, 2);
        const col = new THREE.Mesh(colGeo, new THREE.MeshBasicMaterial({visible:false}));
        col.position.copy(group.position);
        
        this.scene.add(group);
        this.scene.add(col);
        this.colliders.push(col); // Blocks player
        this.gates.push({ mesh: group, collider: col });
        this.grid[x][z] = 2; // Mark on map
    }

    disableGates() {
        this.gates.forEach(g => {
            this.scene.remove(g.mesh);
            this.scene.remove(g.collider);
            const idx = this.colliders.indexOf(g.collider);
            if(idx > -1) this.colliders.splice(idx, 1);
        });
    }

    createSwitch(x, z) {
        const group = new THREE.Group();
        group.position.set(x * this.tileSize, 0, z * this.tileSize);
        
        // Pedestal
        const base = new THREE.Mesh(new THREE.BoxGeometry(4, 6, 4), new THREE.MeshStandardMaterial({color: 0x333}));
        base.position.y = 3;
        group.add(base);

        // Button
        const btn = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 2), new THREE.MeshStandardMaterial({color: 0xff0000, emissive: 0xff0000}));
        btn.position.y = 6.5;
        group.add(btn);
        
        // Hitbox
        const hit = new THREE.Mesh(new THREE.BoxGeometry(8,10,8), new THREE.MeshBasicMaterial({visible:false}));
        group.add(hit);

        group.userData = { type: 'switch', active: true };
        this.scene.add(group);
        this.interactables.push(group);
    }

    createNode(x, z, color, name) {
        const group = new THREE.Group();
        group.position.set(x*this.tileSize, 5, z*this.tileSize);
        
        // Floating Crystal
        const geo = new THREE.OctahedronGeometry(1.5, 0);
        const mat = new THREE.MeshStandardMaterial({ 
            color: color, emissive: color, emissiveIntensity: 2, 
            roughness: 0.2, metalness: 1.0 
        });
        const mesh = new THREE.Mesh(geo, mat);
        group.add(mesh);
        
        // Point Light
        group.add(new THREE.PointLight(color, 4, 15));
        
        // Large Hitbox
        const hit = new THREE.Mesh(new THREE.BoxGeometry(6,6,6), new THREE.MeshBasicMaterial({visible:false}));
        group.add(hit);

        group.userData = { type: 'node', name: name, color: color };
        this.scene.add(group);
        this.interactables.push(group);
    }

    createMainTerminal(x, z) {
        const group = new THREE.Group();
        group.position.set(x*this.tileSize, 0, z*this.tileSize);

        // Monolith
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(6, 12, 6), 
            new THREE.MeshStandardMaterial({ color: 0x111, emissive: 0x00f3ff, emissiveIntensity: 0.2 }));
        mesh.position.y = 6;
        group.add(mesh);

        const hit = new THREE.Mesh(new THREE.BoxGeometry(8, 12, 8), new THREE.MeshBasicMaterial({visible:false}));
        hit.position.y = 6;
        group.add(hit);

        group.userData = { type: 'terminal' };
        this.scene.add(group);
        this.interactables.push(group);
    }

    spawnExit(x, z) {
        // Open wall
        const doorGeo = new THREE.BoxGeometry(this.tileSize, 15, 1);
        
        const createDoor = (offsetX, color, type, text) => {
            const mat = new THREE.MeshStandardMaterial({ color: 0x000, emissive: color, emissiveIntensity: 1 });
            const door = new THREE.Mesh(doorGeo, mat);
            door.position.set((x+offsetX)*this.tileSize, 7.5, z*this.tileSize);
            door.userData = { type: 'ending', endType: type };
            this.scene.add(door);
            this.interactables.push(door);

            // Text Label
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            canvas.width = 256; canvas.height = 64;
            ctx.fillStyle = color.toString(16).replace('0x','#');
            ctx.font = "bold 40px monospace";
            ctx.textAlign = "center";
            ctx.fillText(text, 128, 45);
            const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas) }));
            sprite.position.set(0, 4, 1);
            sprite.scale.set(8, 2, 1);
            door.add(sprite);
        };

        createDoor(-1, 0x00ff00, 'exit', 'ESCAPE');
        createDoor(1, 0x0000ff, 'merge', 'MERGE');
    }
}