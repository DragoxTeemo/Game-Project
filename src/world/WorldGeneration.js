import { createNoise2D } from '../../node_modules/simplex-noise/dist/esm/simplex-noise.js';
import { createGameplaySession } from "./Gameplay.js";
import { mountCombatHUD } from "../combat/CombatHUD.js";
import { drawUnitSprite, preloadSpriteSheets } from "../UI/SpriteSheets.js";
import { getReachableTiles, isPassable, tileCost, unitMovePoints } from "../combat/Pathfinding.js";

const noise2D = createNoise2D();

const canvas = document.getElementById('mapCanvas');
const ctx = canvas.getContext('2d');
const statusText = document.getElementById('statusText');

let lastMicroRender = null;

function carveGuaranteedPathways(grid, width, height) {
    const centerX = Math.floor(width / 2);
    const centerY = Math.floor(height / 2);

    for (let x = 0; x < width; x++) {
        grid[x][centerY] = { type: "floor", isIndestructible: false, isCover: false };
    }
    for (let y = 0; y < height; y++) {
        grid[centerX][y] = { type: "floor", isIndestructible: false, isCover: false };
    }

    return grid;
}

export function injectColumns(grid, width, height, minSpacing = 4, rarityChance = 0.2) {
    if (!Array.isArray(grid) || grid.length === 0) return grid;

    const minX = 3;
    const maxX = width - 4;
    const minY = 3;
    const maxY = height - 4;

    if (minX > maxX || minY > maxY) return grid;

    const placedColumnCenters = [];
    const candidates = [];

    for (let x = minX; x <= maxX; x++) {
        for (let y = minY; y <= maxY; y++) {
            const tile = grid[x]?.[y];
            if (tile && tile.type === "floor") {
                candidates.push({ x, y });
            }
        }
    }

    candidates.sort(() => Math.random() - 0.5);

    for (const candidate of candidates) {
        if (Math.random() > rarityChance) continue;
        const tooClose = placedColumnCenters.some(placed => {
            const distChebyshev = Math.max(Math.abs(candidate.x - placed.x), Math.abs(candidate.y - placed.y));
            return distChebyshev < minSpacing;
        });
        if (!tooClose) {
            grid[candidate.x][candidate.y] = { type: "column", isIndestructible: false, isCover: true };
            placedColumnCenters.push(candidate);
        }
    }

    return grid;
}

// 1. MICRO MAP GENERATION
export function generateMicroMap(width, height, seedOffset = null) {
    const safeW = Math.max(1, Math.floor(Number(width) || 0));
    const safeH = Math.max(1, Math.floor(Number(height) || 0));
    const offset = Number.isFinite(Number(seedOffset)) ? Number(seedOffset) : Math.random() * 1000;

    const grid = [];
    const potentialScraps = [];

    for (let x = 0; x < safeW; x++) {
        grid[x] = [];
        for (let y = 0; y < safeH; y++) {
            const noiseVal = (noise2D((x + offset) * 0.2, (y + offset) * 0.2) + 1) / 2;

            let tileType = "floor";
            let isIndestructible = false;
            let isCover = false;

            if (noiseVal > 0.80) {
                tileType = "scrap";
                isCover = true;
                potentialScraps.push({ x, y, noiseVal });
            } else if (noiseVal > 0.70) {
                tileType = "mud";
            }

            grid[x][y] = { type: tileType, isIndestructible, isCover };
        }
    }

    potentialScraps.sort((a, b) => b.noiseVal - a.noiseVal);
    const confirmedScraps = [];

    for (const candidate of potentialScraps) {
        let tooClose = false;
        for (const placed of confirmedScraps) {
            const distChebyshev = Math.max(Math.abs(candidate.x - placed.x), Math.abs(candidate.y - placed.y));
            if (distChebyshev <= 2) {
                tooClose = true;
                break;
            }
        }
        if (!tooClose) {
            confirmedScraps.push(candidate);
        } else {
            grid[candidate.x][candidate.y] = { type: "mud", isIndestructible: false, isCover: false };
        }
    }

    for (let x = 0; x < safeW; x++) {
        for (let y = 0; y < safeH; y++) {
            if (grid[x][y].type === "mud") {
                let mudNeighbors = 0;
                const allNeighbors = [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]];
                for (const [dx, dy] of allNeighbors) {
                    const nx = x + dx;
                    const ny = y + dy;
                    if (nx >= 0 && nx < safeW && ny >= 0 && ny < safeH && grid[nx][ny].type === "mud") {
                        mudNeighbors++;
                    }
                }
                if (mudNeighbors < 1) {
                    grid[x][y] = { type: "floor", isIndestructible: false, isCover: false };
                }
            }
        }
    }

    const finalGrid = carveGuaranteedPathways(injectColumns(grid, safeW, safeH), safeW, safeH);
    const centerX = Math.floor(safeW / 2);
    const centerY = Math.floor(safeH / 2);
    const partyRow = Math.min(safeH - 1, centerY + 2);
    for (let x = Math.max(0, centerX - 2); x <= Math.min(safeW - 1, centerX + 3); x++) {
        finalGrid[x][partyRow] = { type: "floor", isIndestructible: false, isCover: false };
    }
    finalGrid[centerX][centerY] = { type: "safehouse", isIndestructible: false, isCover: false, safehouse: true };
    const spawnerCandidates = [];
    for (let x = 1; x < safeW - 1; x++) {
        for (let y = 1; y < safeH - 1; y++) {
            if (Math.abs(x - centerX) + Math.abs(y - centerY) < 4) continue;
            if (y === partyRow) continue;
            if (finalGrid[x][y]?.type === "floor") spawnerCandidates.push({ x, y });
        }
    }
    for (let i = spawnerCandidates.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [spawnerCandidates[i], spawnerCandidates[j]] = [spawnerCandidates[j], spawnerCandidates[i]];
    }
    for (const { x, y } of spawnerCandidates.slice(0, Math.min(3, Math.floor((safeW * safeH) / 80)))) {
        finalGrid[x][y] = { type: "spawner", isIndestructible: false, isCover: false, spawner: true };
    }
    return finalGrid;
}

export function drawMicroMapVisual(grid, playerPosition = null, targetCanvas = canvas, targetCtx = ctx, options = {}) {
    if (!targetCanvas || !targetCtx || !Array.isArray(grid) || grid.length === 0 || !Array.isArray(grid[0]) || grid[0].length === 0) {
        return;
    }

    lastMicroRender = { grid, playerPosition, targetCanvas, targetCtx, options };
    const tileWidth = targetCanvas.width / grid.length;
    const tileHeight = targetCanvas.height / grid[0].length;
    const colors = {
        floor: "#918c82",
        mud: "#8b5a2b",
        scrap: "#ff4500",
        column: "#65788e",
        natural_wall: "#333333",
        spawner: "#a21caf",
        safehouse: "#16a34a"
    };

    targetCtx.clearRect(0, 0, targetCanvas.width, targetCanvas.height);

    for (let x = 0; x < grid.length; x++) {
        if (!Array.isArray(grid[x])) continue;
        for (let y = 0; y < grid[x].length; y++) {
            const tile = grid[x][y] || { type: "floor" };
            targetCtx.fillStyle = colors[tile.type] || "#000000";
            targetCtx.fillRect(x * tileWidth, y * tileHeight, tileWidth, tileHeight);
            targetCtx.strokeStyle = "#222";
            targetCtx.strokeRect(x * tileWidth, y * tileHeight, tileWidth, tileHeight);
            if (tile.spawner) {
                targetCtx.fillStyle = "#f0abfc";
                targetCtx.fillRect(x * tileWidth + tileWidth * 0.35, y * tileHeight + tileHeight * 0.35, tileWidth * 0.3, tileHeight * 0.3);
            }
            if (tile.safehouse) {
                targetCtx.fillStyle = "#bbf7d0";
                targetCtx.fillRect(x * tileWidth + tileWidth * 0.25, y * tileHeight + tileHeight * 0.25, tileWidth * 0.5, tileHeight * 0.5);
            }
        }
    }

    for (const tile of options.reachableTiles ?? []) {
        targetCtx.fillStyle = "rgba(56, 189, 248, 0.42)";
        targetCtx.fillRect(tile.x * tileWidth + 1, tile.y * tileHeight + 1, tileWidth - 2, tileHeight - 2);
        targetCtx.strokeStyle = "#bae6fd";
        targetCtx.strokeRect(tile.x * tileWidth + 2, tile.y * tileHeight + 2, tileWidth - 4, tileHeight - 4);
    }

    const players = Array.isArray(playerPosition)
        ? playerPosition
        : playerPosition ? [{ position: playerPosition, isActive: true }] : [];

    if (players.length > 0) {
        players.forEach(player => {
            const position = player.position || player;
            if (!position || typeof position.x !== "number" || typeof position.y !== "number" || !player.unit) return;
            const scale = Math.min(tileWidth / 120, tileHeight / 240);
            const spriteWidth = 120 * scale;
            const spriteHeight = 240 * scale;
            const drawX = position.x * tileWidth + (tileWidth - spriteWidth) / 2;
            const drawY = position.y * tileHeight + tileHeight - spriteHeight;
            drawUnitSprite(targetCtx, player.unit, drawX, drawY, { scale });
        });
    }
}

preloadSpriteSheets().then(() => {
    if (lastMicroRender) drawMicroMapVisual(
        lastMicroRender.grid,
        lastMicroRender.playerPosition,
        lastMicroRender.targetCanvas,
        lastMicroRender.targetCtx,
        lastMicroRender.options
    );
});

export function generateValidatedMacroMap(groupLevel = 1, maxAttempts = 120) {
    const safeLevel = Math.max(1, Number(groupLevel) || 1);
    const attemptLimit = Math.max(1, Math.floor(Number(maxAttempts) || 120));

    let allNodes = new Map();
    let fallbackNodes = new Map();
    let valid = false;

    for (let attempt = 0; attempt < attemptLimit; attempt++) {
        const roomCount = Math.min(20, Math.floor(6 + (safeLevel * 0.35)));
        const loopChance = Math.min(0.85, 0.15 + (safeLevel * 0.015));
        const chestChance = Math.min(0.4, 0.1 + (safeLevel * 0.005));

        allNodes = new Map();
        const occupiedCoords = new Set();
        const currentX = 0;
        const currentY = 0;

        const startingEnemies = Math.max(1, Math.floor(Math.random() * 2) + Math.floor(safeLevel / 10));
        const firstNode = {
            id: "Room_0",
            x: currentX,
            y: currentY,
            connections: [],
            enemies: startingEnemies,
            hasChest: false,
            isStart: true,
            isCampfire: false
        };
        allNodes.set(firstNode.id, firstNode);
        occupiedCoords.add(`${currentX},${currentY}`);

        let i = 1;
        let currentActiveNode = firstNode;
        let safetyCounter = 0;
        const maxPlacementSteps = roomCount * 25;

        while (i < roomCount && safetyCounter < maxPlacementSteps) {
            safetyCounter++;
            const directions = [{ x: 0, y: -1 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 1, y: 0 }];
            directions.sort(() => Math.random() - 0.5);

            let placedOne = false;
            for (const dir of directions) {
                const nextX = currentActiveNode.x + dir.x;
                const nextY = currentActiveNode.y + dir.y;
                const coordKey = `${nextX},${nextY}`;

                if (!occupiedCoords.has(coordKey)) {
                    const newNodeId = `Room_${i}`;
                    const enemyScalingCount = Math.floor(Math.random() * 2) + Math.floor(safeLevel / 10);

                    const newNode = {
                        id: newNodeId,
                        x: nextX,
                        y: nextY,
                        connections: [currentActiveNode.id],
                        enemies: Math.max(1, enemyScalingCount),
                        hasChest: Math.random() < chestChance,
                        isStart: false,
                        isCampfire: false
                    };

                    currentActiveNode.connections.push(newNodeId);
                    allNodes.set(newNodeId, newNode);
                    occupiedCoords.add(coordKey);

                    currentActiveNode = Math.random() > 0.4 ? newNode : firstNode;
                    i++;
                    placedOne = true;
                    break;
                }
            }

            if (!placedOne) {
                const nodeKeys = Array.from(allNodes.keys());
                currentActiveNode = allNodes.get(nodeKeys[Math.floor(Math.random() * nodeKeys.length)]);
            }
        }

        const nodeList = Array.from(allNodes.values());
        if (safeLevel > 5) {
            for (const nodeA of nodeList) {
                for (const nodeB of nodeList) {
                    if (nodeA.id !== nodeB.id && !nodeA.connections.includes(nodeB.id)) {
                        const dist = Math.abs(nodeA.x - nodeB.x) + Math.abs(nodeA.y - nodeB.y);
                        if (dist === 1 && Math.random() < loopChance) {
                            nodeA.connections.push(nodeB.id);
                            nodeB.connections.push(nodeA.id);
                        }
                    }
                }
            }
        }

        for (const nodeA of nodeList) {
            if (nodeA.hasChest) {
                for (const neighborId of nodeA.connections) {
                    const neighbor = allNodes.get(neighborId);
                    if (neighbor && neighbor.hasChest && !neighbor.isStart) {
                        neighbor.hasChest = false;
                    }
                }
            }
        }

        assignCampfiresToMacroMap(allNodes, allNodes.size);

        const startNode = allNodes.get("Room_0");
        const orthogonalDirs = [{ x: 0, y: 1 }, { x: 0, y: -1 }, { x: 1, y: 0 }, { x: -1, y: 0 }];
        let surroundingCount = 0;
        for (const dir of orthogonalDirs) {
            const checkKey = `${startNode.x + dir.x},${startNode.y + dir.y}`;
            if (occupiedCoords.has(checkKey)) {
                surroundingCount++;
            }
        }

        const isFullyAccessible = isMapFullyAccessible(startNode, allNodes);

        let invalidCampfireChestConnection = false;
        for (const node of nodeList) {
            if (node.isCampfire) {
                for (const neighborId of node.connections) {
                    const neighbor = allNodes.get(neighborId);
                    if (neighbor && neighbor.hasChest) {
                        invalidCampfireChestConnection = true;
                        break;
                    }
                }
            }
            if (invalidCampfireChestConnection) break;
        }

        if (isFullyAccessible) {
            fallbackNodes = allNodes;
        }

        if (surroundingCount < 4 && isFullyAccessible && !invalidCampfireChestConnection) {
            valid = true;
            break;
        }
    }

    const finalNodes = valid ? allNodes : (fallbackNodes.size > 0 ? fallbackNodes : allNodes);
    return { success: true, validated: valid, allNodes: finalNodes, groupLevel: safeLevel };
}

export function connectMicroMapToGameplay(
    controller,
    grid,
    {
        tileWidth = canvas.width / grid.length,
        tileHeight = canvas.height / grid[0].length,
        collisionRadius = Math.min(tileWidth, tileHeight) * 0.2,
        targetCanvas = canvas,
        targetCtx = ctx
    } = {}
) {
    if (!controller || !Array.isArray(grid) || grid.length === 0 || !Array.isArray(grid[0]) || grid[0].length === 0) {
        throw new TypeError("A gameplay controller and non-empty micro map are required.");
    }

    const width = grid.length * tileWidth;
    const height = grid[0].length * tileHeight;
    controller.bounds = { width, height };
    controller.grid = grid;
    controller.canMove = ({ x, y }) => {
        if (controller.director?.gameState !== "MAP_EXPLORATION") return false;
        const occupiedByParty = controller.director.party.some(member => member !== controller.player && member.x === x && member.y === y);
        return Number.isInteger(x) && Number.isInteger(y) && !occupiedByParty && isPassable(grid, x, y);
    };
    controller.tileMode = true;
    controller.bounds = { width: grid.length - 1, height: grid[0].length - 1 };
    controller.getMoveCost = tile => tileCost(tile, controller.player);

    const startEncounter = (player = controller.player, cause = "manual") => {
        const director = controller.director;
        if (!director || director.gameState !== "MAP_EXPLORATION") return;
        if (cause === "spawner") {
            const tile = grid[controller.position.x]?.[controller.position.y];
            if (tile?.spawner) {
                tile.spawner = false;
                tile.spentSpawner = true;
                tile.type = "floor";
            }
        }
        const explorationPositions = director.party.map(member => member.position ? { ...member.position } : null);
        const seed = Math.floor(Math.random() * 100000);
        director.startCombat({ width: grid.length, height: grid[0].length, grid, seed, enemyCount: 1 + Math.floor(Math.random() * 3) }, grid);
        mountCombatHUD(director, {
            actor: player,
            returnFocus: targetCanvas,
            onReturn: () => {
                director.party.forEach((member, index) => {
                    if (explorationPositions[index]) member.position = explorationPositions[index];
                });
                controller.position = { ...(controller.player?.position ?? controller.position) };
                drawMicroMapVisual(grid, director.party.map(member => ({
                    unit: member,
                    position: member.position,
                    isActive: member === controller.player
                })), targetCanvas, targetCtx);
                if (statusText) statusText.textContent = "Combat ended. Explore the area with WASD; press E to enter another encounter.";
            }
        });
        if (statusText) statusText.textContent = `${cause === "spawner" ? "Virus spawner triggered" : "Random encounter triggered"}. Choose a combat action.`;
    };
    controller.startEncounter = startEncounter;
    controller.onInteract = () => {
        const tile = grid[controller.position.x]?.[controller.position.y];
        startEncounter(controller.player, tile?.spawner ? "spawner" : "manual");
    };
    controller.enterSafehouse = () => {
        const director = controller.director;
        if (!director) return;
        director.clearLifecycleTimers?.();
        director.transitionToken++;
        director.activeEnemies = [];
        director.turnQueue = [];
        director.pendingActor = null;
        director.awaitingHeroInput = false;
        director.combatEnded = false;
        director.gameState = "MAP_EXPLORATION";
        const home = grid.flatMap((col, x) => col.map((tile, y) => tile?.safehouse ? { x, y } : null)).find(Boolean) ?? { x: Math.floor(grid.length / 2), y: Math.floor(grid[0].length / 2) };
        director.party.forEach((member, index) => {
            member.x = home.x - 2 + index;
            member.y = home.y;
            member.position = { x: member.x, y: member.y };
        });
        controller.position = { ...controller.player.position };
        controller.movesRemaining = unitMovePoints(controller.player);
        controller.attach();
        controller.onMove(controller.position, controller.player);
        if (statusText) statusText.textContent = "Safehouse reached. Rest, craft, cook, or press Numpad 3 to return here.";
        director.refreshCombatHUD?.();
        director.storyDirector?.trigger?.("campfire", { level: director.currentGroupLevel, party: director.party })?.catch?.(error => console.error("Safehouse story failed:", error));
    };
    controller.onMove = (position, player) => {
        const positions = controller.director.party.map(member => ({ unit: member, position: member.position, isActive: member === player }));
        const reachableTiles = getReachableTiles(grid, position, controller.movesRemaining, controller.director.party, player);
        drawMicroMapVisual(grid, positions, targetCanvas, targetCtx, { reachableTiles, activeUnit: player });
        const tile = grid[position.x]?.[position.y];
        if (tile?.spawner) startEncounter(player, "spawner");
        else if (tile?.safehouse) {
            if (statusText) statusText.textContent = "Safehouse tile reached. Use the supplies panel, or Numpad 3 to jump back here.";
        } else {
            const turnIndex = Math.max(0, controller.director.party.indexOf(player));
            if (statusText) statusText.textContent = `Turn ${turnIndex + 1}/${controller.director.party.length}: ${player.codename} at ${position.x},${position.y} | Moves ${controller.movesRemaining}/${unitMovePoints(player)} | WASD move, Space/End turn, E encounter`;
        }
    };
    drawMicroMapVisual(grid, controller.director.party.map(member => ({ unit: member, position: member.position, isActive: member === controller.player })), targetCanvas, targetCtx, {
        reachableTiles: getReachableTiles(grid, controller.position, controller.movesRemaining, controller.director.party, controller.player),
        activeUnit: controller.player
    });
    return controller;
}

export function createMicroMapGameplaySession(
    riderKeys,
    grid,
    {
        tileWidth = canvas.width / grid.length,
        tileHeight = canvas.height / grid[0].length,
        collisionRadius,
        controllerOptions = {},
        targetCanvas = canvas,
        targetCtx = ctx
    } = {}
) {
    const startPosition = controllerOptions.startPosition || { x: Math.floor(grid.length / 2) - 2, y: Math.floor(grid[0].length / 2) + 2 };
    const session = createGameplaySession(riderKeys, { ...controllerOptions, startPosition, tileMode: true });
    session.director.party.forEach((member, index) => {
        member.x = startPosition.x + index;
        member.y = startPosition.y;
        member.position = { x: member.x, y: member.y };
    });
    session.controller.position = { ...session.controller.player.position };
    session.controller.movesRemaining = unitMovePoints(session.controller.player);
    connectMicroMapToGameplay(session.controller, grid, {
        tileWidth,
        tileHeight,
        collisionRadius,
        targetCanvas,
        targetCtx
    });
    return session;
}

function assignCampfiresToMacroMap(allNodes, roomCount) {
    const targetCampfires = roomCount >= 16 ? 3 : roomCount >= 10 ? 2 : roomCount >= 8 ? 1 : 0;
    if (targetCampfires === 0) return;

    const candidateNodes = Array.from(allNodes.values()).filter(node => {
        const isAdjacentToSpawn = node.connections.includes("Room_0");
        const touchesChest = node.connections.some(neighborId => {
            const neighbor = allNodes.get(neighborId);
            return neighbor && neighbor.hasChest;
        });

        return !node.isStart && node.id !== "Room_0" && !node.hasChest && !isAdjacentToSpawn && !touchesChest;
    });

    candidateNodes.sort(() => Math.random() - 0.5);

    let placedCampfires = 0;
    for (const node of candidateNodes) {
        if (placedCampfires >= targetCampfires) break;
        const followsActionRoom = node.connections.some(neighborId => {
            const neighbor = allNodes.get(neighborId);
            return neighbor && neighbor.enemies > 0 && !neighbor.isStart;
        });

        if (followsActionRoom || node.enemies > 0) {
            node.isCampfire = true;
            node.enemies = 0;
            placedCampfires++;
        }
    }
}

export function drawMacroMapVisual(macroData) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!macroData || !macroData.allNodes || typeof macroData.allNodes.values !== "function") return;

    const nodes = Array.from(macroData.allNodes.values());
    if (nodes.length === 0) return;

    const minX = Math.min(...nodes.map(n => n.x));
    const maxX = Math.max(...nodes.map(n => n.x));
    const minY = Math.min(...nodes.map(n => n.y));
    const maxY = Math.max(...nodes.map(n => n.y));
    const spanX = Math.max(1, maxX - minX);
    const spanY = Math.max(1, maxY - minY);
    const padding = 60;
    const usableW = Math.max(1, canvas.width - padding * 2);
    const usableH = Math.max(1, canvas.height - padding * 2);

    const getCanvasCoords = (nx, ny) => ({
        x: padding + ((nx - minX) / spanX) * usableW,
        y: padding + ((ny - minY) / spanY) * usableH
    });

    ctx.strokeStyle = "#4ea8de";
    ctx.lineWidth = 3;
    const drawn = new Set();

    for (const node of nodes) {
        const posA = getCanvasCoords(node.x, node.y);
        for (const neighborId of node.connections || []) {
            const neighbor = macroData.allNodes.get(neighborId);
            if (neighbor) {
                const pairKey = [node.id, neighborId].sort().join("-");
                if (!drawn.has(pairKey)) {
                    drawn.add(pairKey);
                    const posB = getCanvasCoords(neighbor.x, neighbor.y);
                    ctx.beginPath();
                    ctx.moveTo(posA.x, posA.y);
                    ctx.lineTo(posB.x, posB.y);
                    ctx.stroke();
                }
            }
        }
    }

    for (const node of nodes) {
        const pos = getCanvasCoords(node.x, node.y);
        if (node.id === "Room_0" || node.isStart) ctx.fillStyle = "#38b000";
        else if (node.hasChest) ctx.fillStyle = "#7209b7";
        else if (node.isCampfire) ctx.fillStyle = "#fb8500";
        else ctx.fillStyle = "#ffb703";

        ctx.beginPath();
        ctx.arc(pos.x, pos.y, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#000";
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = "#fff";
        ctx.font = "bold 9px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(node.id.replace("Room_", "R"), pos.x, pos.y);
    }
}

function isMapFullyAccessible(startNode, allNodes) {
    if (!startNode || !allNodes || allNodes.size === 0) return false;
    const visited = new Set();
    const queue = [startNode];
    visited.add(startNode.id);

    while (queue.length > 0) {
        const currentNode = queue.shift();
        for (const neighborId of currentNode.connections || []) {
            const neighborNode = allNodes.get(neighborId);
            if (neighborNode && !visited.has(neighborNode.id)) {
                visited.add(neighborNode.id);
                queue.push(neighborNode);
            }
        }
    }
    return visited.size === allNodes.size;
}
