<script setup lang="ts">
import { computed, ref } from "vue";

const props = defineProps<{ disabled?: boolean }>();
const emit = defineEmits<{ send: [text: string] }>();

const text = ref("");
const canSend = computed(() => !props.disabled && text.value.trim().length > 0);

function submit(): void {
  if (!canSend.value) return;
  emit("send", text.value.trim());
  text.value = "";
}

function onKeydown(event: KeyboardEvent): void {
  // Enter sends. Shift+Enter adds a new line. Ignore Enter while an IME is composing.
  if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    submit();
  }
}
</script>

<template>
  <div class="composer">
    <textarea
      v-model="text"
      class="composer__input"
      aria-label="Your message"
      placeholder="Write a message to the Residents Association..."
      rows="4"
      :disabled="disabled"
      @keydown="onKeydown"
    />
    <div class="composer__footer">
      <span class="composer__hint">Enter to send · Shift+Enter for a new line</span>
      <button type="button" class="composer__send" :disabled="!canSend" @click="submit">
        Send
      </button>
    </div>
  </div>
</template>

<style scoped>
.composer {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 16px;
  padding: 14px 14px 12px;
  transition: border-color 0.15s, box-shadow 0.15s;
}
.composer:focus-within {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px var(--accent-ring);
}
.composer__input {
  display: block;
  width: 100%;
  resize: vertical;
  min-height: 96px;
  background: transparent;
  border: 0;
  outline: 0;
  color: var(--text);
  font: inherit;
  line-height: 1.5;
}
.composer__input::placeholder {
  color: var(--muted);
}
.composer__input:disabled {
  opacity: 0.6;
}
.composer__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 8px;
}
.composer__hint {
  color: var(--muted);
  font-size: 0.78rem;
}
.composer__send {
  background: linear-gradient(135deg, var(--accent), var(--accent-2));
  border: 0;
  border-radius: 10px;
  padding: 9px 22px;
  color: #0b0d12;
  font: inherit;
  font-weight: 600;
  cursor: pointer;
  transition: transform 0.1s, filter 0.15s, opacity 0.15s;
}
.composer__send:hover:not(:disabled) {
  filter: brightness(1.1);
}
.composer__send:active:not(:disabled) {
  transform: translateY(1px);
}
.composer__send:focus-visible {
  outline: 2px solid var(--text);
  outline-offset: 2px;
}
.composer__send:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}
</style>
