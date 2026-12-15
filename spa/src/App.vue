<script setup lang="ts">
import type { TicketClient } from "./api/ticketClient";
import ChatComposer from "./components/ChatComposer.vue";
import ChatExchange from "./components/ChatExchange.vue";
import { useChat } from "./composables/useChat";

// The client comes from outside (see main.ts), so tests can pass a fake one.
const props = defineProps<{ client: TicketClient }>();
const { exchanges, isSending, send } = useChat(props.client);
</script>

<template>
  <main class="app">
    <header class="header">
      <h1 class="title"><span class="logo" aria-hidden="true"></span>RA Assistant</h1>
      <p class="subtitle">
        Tell the Residents Association what is on your mind. I will sort your message and
        write a short reply.
      </p>
    </header>

    <ChatComposer :disabled="isSending" @send="send" />

    <section class="exchanges" aria-live="polite" aria-label="Conversation">
      <p v-if="exchanges.length === 0" class="empty">
        Write a message above and the answer will appear here.
      </p>
      <ChatExchange v-for="exchange in exchanges" :key="exchange.id" :exchange="exchange" />
    </section>
  </main>
</template>

<style scoped>
.app {
  display: grid;
  gap: 24px;
  width: min(720px, 100%);
  margin: 0 auto;
  padding: 48px 20px 64px;
}
.header {
  display: grid;
  gap: 8px;
}
.title {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 0;
  font-size: 1.6rem;
  font-weight: 700;
  letter-spacing: -0.02em;
}
.logo {
  width: 14px;
  height: 14px;
  border-radius: 5px;
  background: linear-gradient(135deg, var(--accent), var(--accent-2));
  box-shadow: 0 0 18px var(--accent-ring);
}
.subtitle {
  margin: 0;
  color: var(--muted);
  line-height: 1.5;
}
.exchanges {
  display: grid;
  gap: 22px;
}
.empty {
  margin: 8px 0 0;
  color: var(--muted);
  text-align: center;
}
</style>
