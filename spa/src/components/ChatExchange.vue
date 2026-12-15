<script setup lang="ts">
import type { Exchange } from "../composables/useChat";
import { priorityLabel, responsibleLabel, sentimentLabel } from "../lib/labels";

defineProps<{ exchange: Exchange }>();
</script>

<template>
  <article class="exchange">
    <div class="bubble bubble--user">
      <span class="who">You</span>
      <p class="text">{{ exchange.userText }}</p>
    </div>

    <div class="bubble bubble--bot">
      <span class="who">Assistant</span>

      <p v-if="exchange.status === 'pending'" class="pending" role="status">
        Classifying<span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>
      </p>

      <p v-else-if="exchange.status === 'error'" class="error" role="alert">
        {{ exchange.error }}
      </p>

      <template v-else-if="exchange.result">
        <p class="reply">{{ exchange.result.reply }}</p>
        <p class="summary">
          <span class="summary__label">Summary</span>
          {{ exchange.result.summary }}
        </p>
        <ul class="badges">
          <li class="badge" :data-priority="exchange.result.priority">
            {{ priorityLabel(exchange.result.priority) }}
          </li>
          <li class="badge" :data-sentiment="exchange.result.sentiment">
            {{ sentimentLabel(exchange.result.sentiment) }}
          </li>
          <li class="badge" data-responsible>
            {{ responsibleLabel(exchange.result.responsible) }}
          </li>
        </ul>
      </template>
    </div>
  </article>
</template>

<style scoped>
.exchange {
  display: grid;
  gap: 10px;
  animation: rise 0.25s ease-out;
}
.bubble {
  border-radius: 16px;
  padding: 12px 16px;
  max-width: 100%;
}
.bubble--user {
  justify-self: end;
  background: var(--accent-soft);
  border: 1px solid var(--accent-line);
  max-width: 85%;
}
.bubble--bot {
  justify-self: stretch;
  background: var(--surface);
  border: 1px solid var(--border);
}
.who {
  display: block;
  margin-bottom: 4px;
  color: var(--muted);
  font-size: 0.72rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
p {
  margin: 0;
}
.text {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.reply {
  font-size: 1.05rem;
  line-height: 1.55;
}
.summary {
  margin-top: 10px;
  color: var(--muted);
  font-size: 0.9rem;
  line-height: 1.5;
}
.summary__label {
  margin-right: 6px;
  color: var(--text);
  font-weight: 600;
}
.badges {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 14px 0 0;
  padding: 0;
  list-style: none;
}
.badge {
  border: 1px solid var(--badge-line, var(--border));
  background: var(--badge-bg, transparent);
  color: var(--badge-text, var(--muted));
  border-radius: 999px;
  padding: 3px 12px;
  font-size: 0.78rem;
  font-weight: 600;
}
.badge[data-priority="high"] {
  --badge-text: #ff8a8a;
  --badge-bg: rgba(255, 107, 107, 0.12);
  --badge-line: rgba(255, 107, 107, 0.35);
}
.badge[data-priority="medium"] {
  --badge-text: #f5c05a;
  --badge-bg: rgba(245, 184, 75, 0.12);
  --badge-line: rgba(245, 184, 75, 0.35);
}
.badge[data-priority="low"] {
  --badge-text: #5fe08f;
  --badge-bg: rgba(74, 222, 128, 0.12);
  --badge-line: rgba(74, 222, 128, 0.35);
}
.badge[data-sentiment="low"] {
  --badge-text: #f4a3b5;
  --badge-bg: rgba(240, 143, 160, 0.12);
  --badge-line: rgba(240, 143, 160, 0.35);
}
.badge[data-sentiment="normal"] {
  --badge-text: #b4bdd4;
  --badge-bg: rgba(154, 164, 189, 0.12);
  --badge-line: rgba(154, 164, 189, 0.3);
}
.badge[data-sentiment="high"] {
  --badge-text: #62e6b8;
  --badge-bg: rgba(94, 224, 176, 0.12);
  --badge-line: rgba(94, 224, 176, 0.35);
}
.badge[data-responsible] {
  --badge-text: #a9b4ff;
  --badge-bg: var(--accent-soft);
  --badge-line: var(--accent-line);
}
.pending {
  color: var(--muted);
}
.dots i {
  display: inline-block;
  width: 4px;
  height: 4px;
  margin-left: 3px;
  border-radius: 50%;
  background: currentColor;
  animation: blink 1.2s infinite ease-in-out;
}
.dots i:nth-child(2) {
  animation-delay: 0.2s;
}
.dots i:nth-child(3) {
  animation-delay: 0.4s;
}
.error {
  color: #ff9b9b;
}
@keyframes blink {
  0%,
  80%,
  100% {
    opacity: 0.2;
  }
  40% {
    opacity: 1;
  }
}
@keyframes rise {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .exchange,
  .dots i {
    animation: none;
  }
}
</style>
