import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { LevelManager } from './level.js';
import { UIManager } from './ui.js';

const CONFIG = { TILE_SIZE: 15, HACK_TIME: 1500 }; // 1.5 seconds to hack

// SYSTEMS
let scene, camera, renderer, composer, controls;
let level, ui, raycaster;

// STATE
let move = { f: false, b: false, l: false, r: false };
let prevTime = performance.now();
let velocity = new THREE.Vector3();
let direction = new THREE.Vector3();

// INTERACTION STATE
let interactState = { 
    holding: false, 
    startTime: 0, 
    target: null 
};

init();
animate();

function init() {
    // 1. SCENE
    scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x000510, 0.025); // Darker, blue-ish fog
    
    camera = new THREE.PerspectiveCamera(75, window.innerWidth/window.innerHeight, 0.1, 1000);
    camera.position.y = 6;

    renderer = new THREE.WebGLRenderer({ antialias: false });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ReinhardToneMapping;
    document.body.appendChild(renderer.domElement);

    // 2. POST FX
    const renderPass = new RenderPass(scene, camera);
    const bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 1.5, 0.4, 0.85);
    bloomPass.threshold = 0.15; bloomPass.strength = 1.5; bloomPass.radius = 0.5;
    
    composer = new EffectComposer(renderer);
    composer.addPass(renderPass);
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());

    // 3. GAME LOGIC
    ui = new UIManager();
    level = new LevelManager(scene, CONFIG.TILE_SIZE);
    level.generate();

    controls = new PointerLockControls(camera, document.body);
    
    // STARTUP SEQUENCE
    document.getElementById('start-btn').addEventListener('click', () => controls.lock());
    controls.addEventListener('lock', () => {
        document.getElementById('start-screen').style.opacity = 0;
        setTimeout(() => document.getElementById('start-screen').style.display = 'none', 500);
        ui.log("SYSTEM ONLINE.");
        setTimeout(() => ui.log("ERROR: LASER CONTAINMENT ACTIVE."), 1000);
        setTimeout(() => ui.log("MISSION: FIND SWITCH TO DISABLE GRID."), 2000);
    });
    controls.addEventListener('unlock', () => {
        document.getElementById('start-screen').style.display = 'flex';
        document.getElementById('start-screen').style.opacity = 1;
    });

    // INPUTS
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('keyup', onKeyUp);
    window.addEventListener('resize', onResize);

    raycaster = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, 0, 1), 0, 30);

    // LIGHTING
    const hemi = new THREE.HemisphereLight(0x00f3ff, 0x000000, 0.2);
    scene.add(hemi);
    
    // Flashlight attached to camera
    const flash = new THREE.SpotLight(0xffffff, 5, 60, 0.5, 0.5, 1);
    flash.position.set(0,0,0);
    camera.add(flash);
    scene.add(camera);

    // SPAWN PLAYER
    controls.getObject().position.set(CONFIG.TILE_SIZE * 10, 6, CONFIG.TILE_SIZE * 10);
}

function onKeyDown(e) {
    switch(e.code) {
        case 'KeyW': move.f = true; break;
        case 'KeyS': move.b = true; break;
        case 'KeyA': move.l = true; break;
        case 'KeyD': move.r = true; break;
        case 'KeyE': 
            if(!interactState.holding) {
                interactState.holding = true;
                interactState.startTime = performance.now();
            }
            break;
    }
}

function onKeyUp(e) {
    switch(e.code) {
        case 'KeyW': move.f = false; break;
        case 'KeyS': move.b = false; break;
        case 'KeyA': move.l = false; break;
        case 'KeyD': move.r = false; break;
        case 'KeyE': 
            interactState.holding = false; 
            interactState.target = null;
            ui.updateHackProgress(0);
            break;
    }
}

function checkInteraction() {
    raycaster.setFromCamera(new THREE.Vector2(0,0), camera);
    const intersects = raycaster.intersectObjects(level.interactables, true);

    if(intersects.length > 0) {
        let obj = intersects[0].object;
        while(obj.parent && !obj.userData.type) { obj = obj.parent; } // Traverse up

        if(obj.userData.type) {
            // Show Prompt
            let verb = obj.userData.type === 'ending' ? "ACTIVATE" : "HACK";
            ui.showInteraction(true, `[HOLD E] ${verb} ${obj.userData.type.toUpperCase()}`);
            
            // Handle Hacking Logic
            if(interactState.holding) {
                const elapsed = performance.now() - interactState.startTime;
                const progress = Math.min(elapsed / CONFIG.HACK_TIME, 1.0);
                ui.updateHackProgress(progress);

                if(progress >= 1.0) {
                    completeInteraction(obj);
                    interactState.holding = false; // Reset
                    ui.updateHackProgress(0);
                }
            }
        } else {
            resetInteractUI();
        }
    } else {
        resetInteractUI();
    }
}

function resetInteractUI() {
    ui.showInteraction(false);
    ui.updateHackProgress(0);
    if(interactState.holding) interactState.startTime = performance.now(); // Reset timer if aim lost
}

function completeInteraction(obj) {
    const type = obj.userData.type;

    if(type === 'switch') {
        if(obj.userData.active) {
            obj.userData.active = false;
            obj.children[1].material.emissive.setHex(0x000000); // Turn off light
            level.disableGates();
            ui.log("LASER GRID DISABLED.");
            ui.updateObjective('lasers', 'completed');
            ui.updateObjective('nodes', 'active');
        }
    }
    else if(type === 'node') {
        level.collectedNodes++;
        scene.remove(obj);
        level.interactables.splice(level.interactables.indexOf(obj), 1);
        
        ui.log(`DECRYPTED: ${obj.userData.name}`);
        ui.updateObjective('nodes', 'active', `Decrypt Data Nodes (${level.collectedNodes}/3)`);

        if(level.collectedNodes === 3) {
            ui.updateObjective('nodes', 'completed');
            ui.updateObjective('terminal', 'active');
            ui.log("MAINFRAME KEY GENERATED.");
            level.isTerminalUnlocked = true;
        }
    }
    else if(type === 'terminal') {
        if(level.isTerminalUnlocked) {
            level.spawnExit(18, 18); 
            ui.log("MAINFRAME BREACHED. EXITS LOCATED.");
            ui.updateObjective('terminal', 'completed');
            obj.children[0].material.emissive.setHex(0x00ff00);
        } else {
            ui.log("ACCESS DENIED. ENCRYPTION KEYS MISSING.");
        }
    }
    else if(type === 'ending') {
        document.exitPointerLock();
        alert(obj.userData.endType === 'exit' ? "ESCAPED." : "INTEGRATED.");
        location.reload();
    }
}

function onResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    composer.setSize(window.innerWidth, window.innerHeight);
}

function animate() {
    requestAnimationFrame(animate);

    const time = performance.now();
    const delta = (time - prevTime) / 1000;
    prevTime = time;

    if(controls.isLocked) {
        // PHYSICS
        velocity.x -= velocity.x * 10.0 * delta;
        velocity.z -= velocity.z * 10.0 * delta;
        direction.z = Number(move.f) - Number(move.b);
        direction.x = Number(move.r) - Number(move.l);
        direction.normalize();

        if (move.f || move.b) velocity.z -= direction.z * 300.0 * delta;
        if (move.l || move.r) velocity.x -= direction.x * 300.0 * delta;

        controls.moveRight(-velocity.x * delta);
        controls.moveForward(-velocity.z * delta);

        // COLLISION
        const pPos = controls.getObject().position;
        level.colliders.forEach(obj => {
            // Simple Box AABB
            const dx = Math.abs(pPos.x - obj.position.x);
            const dz = Math.abs(pPos.z - obj.position.z);
            if (dx < 9 && dz < 9) {
                const dir = new THREE.Vector3().subVectors(pPos, obj.position).normalize();
                controls.getObject().position.addScaledVector(dir, 0.25);
                velocity.set(0,0,0);
            }
        });

        checkInteraction();
        ui.drawMiniMap(level.grid, pPos, level.mazeSize, CONFIG.TILE_SIZE);
    }

    // ANIMATIONS
    level.interactables.forEach(obj => {
        if(obj.userData.type === 'node') {
            obj.rotation.y += delta;
            obj.position.y = 5 + Math.sin(time * 0.002);
        }
    });

    // Animate Laser Gates
    level.gates.forEach(g => {
        g.mesh.children[0].material.opacity = 0.4 + Math.sin(time * 0.02) * 0.2;
    });

    composer.render();
}