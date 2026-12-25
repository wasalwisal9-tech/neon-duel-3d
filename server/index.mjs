
import { Room, defineRoom } from "colyseus";

class DuelRoom extends Room {
  maxClients = 2;

  onCreate() {
    this.players = new Map();
    this.order = [];
    this.score = [0, 0];

    this.onMessage("move", (client, p = {}) => {
      const player = this.players.get(client.sessionId);
      if (!player) return;

      player.x = clamp(p.x, -25, 25);
      player.y = clamp(p.y, 0, 5);
      player.z = clamp(p.z, -25, 25);
      player.yaw = Number(p.yaw) || 0;

      this.broadcastState();
    });

    this.onMessage("shoot", (client, shot = {}) => {
      const shooter = this.players.get(client.sessionId);
      const targetId = shot.target;
      const target = this.players.get(targetId);

      if (!shooter || !target || targetId === client.sessionId) return;

      const dx = target.x - (Number(shot.x) || 0);
      const dy = target.y + 1 - (Number(shot.y) || 0);
      const dz = target.z - (Number(shot.z) || 0);

      const distance = Math.hypot(dx, dy, dz);

      const length =
        Math.hypot(
          Number(shot.dx) || 0,
          Number(shot.dy) || 0,
          Number(shot.dz) || 0
        ) || 1;

      const dot =
        (dx * (Number(shot.dx) || 0) +
          dy * (Number(shot.dy) || 0) +
          dz * (Number(shot.dz) || 0)) /
        ((distance || 1) * length);

      const weapon = Math.max(
        1,
        Math.min(4, Number(shot.weapon) | 0)
      );

      const damage = [0, 18, 48, 10, 75][weapon];

      if (distance < 65 && dot > 0.965) {
        target.hp -= damage;

        this.clients
          .find((c) => c.sessionId === targetId)
          ?.send("event", {
            type: "hit",
            target: targetId,
            damage
          });

        if (target.hp <= 0) {
          this.eliminate(client.sessionId, targetId);
        }
      }

      this.broadcastState();
    });

    this.onMessage("grenade", (client, p = {}) => {
      for (const [id, target] of this.players) {
        if (id === client.sessionId) continue;

        if (
          Math.hypot(
            target.x - (Number(p.x) || 0),
            target.z - (Number(p.z) || 0)
          ) < 4
        ) {
          target.hp -= 55;

          this.clients
            .find((c) => c.sessionId === id)
            ?.send("event", {
              type: "hit",
              target: id,
              damage: 55
            });

          if (target.hp <= 0) {
            this.eliminate(client.sessionId, id);
          }
        }
      }

      this.broadcastState();
    });

    this.onMessage("build", () => {});
  }

  onJoin(client) {
    const slot = this.order.length;

    this.order.push(client.sessionId);

    this.players.set(client.sessionId, {
      x: slot === 0 ? -8 : 8,
      y: 0,
      z: 0,
      yaw: slot === 0 ? Math.PI / 2 : -Math.PI / 2,
      hp: 100
    });

    client.send("joined", {});
    this.broadcastState();
  }

  onLeave(client) {
    this.players.delete(client.sessionId);

    this.order = this.order.filter(
      (id) => id !== client.sessionId
    );

    this.broadcastState();
  }

  eliminate(winnerId, loserId) {
    const index = this.order.indexOf(winnerId);

    if (index >= 0) {
      this.score[index]++;
    }

    const loser = this.players.get(loserId);

    if (loser) {
      loser.hp = 100;
      loser.x = loserId === this.order[0] ? -8 : 8;
      loser.y = 0;
      loser.z = 0;
    }

    this.broadcast("event", {
      type: "round",
      text: "Elimination! New round starting."
    });
  }

  broadcastState() {
    this.broadcast("snapshot", {
      players: Object.fromEntries(this.players),
      score: this.score
    });
  }
}

function clamp(value, min, max) {
  const number = Number(value) || 0;
  return Math.max(min, Math.min(max, number));
}

export const rooms = {
  duel: defineRoom(DuelRoom)
};
