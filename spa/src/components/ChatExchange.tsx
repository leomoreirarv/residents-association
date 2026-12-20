import type { Exchange } from "../hooks/useChat";
import { TicketCard } from "./cards";
import "./ChatExchange.css";

interface Props {
  exchange: Exchange;
}

export default function ChatExchange({ exchange }: Props) {
  return (
    <article className="exchange">
      <div className="bubble bubble--user">
        <span className="who">You</span>
        {/* React escapes text, so the user text is never shown as HTML. */}
        <p className="exchange__text">{exchange.userText}</p>
      </div>

      <div className="bubble bubble--bot">
        <span className="who">Assistant</span>

        {exchange.status === "pending" && (
          <p className="exchange__pending" role="status">
            Classifying
            <span className="dots" aria-hidden="true">
              <i></i>
              <i></i>
              <i></i>
            </span>
          </p>
        )}

        {exchange.status === "error" && (
          <p className="exchange__error" role="alert">
            {exchange.error}
          </p>
        )}

        {exchange.status === "done" && exchange.result && <TicketCard result={exchange.result} />}
      </div>
    </article>
  );
}
