"use client";

import { sansSerifFont } from "@/styles/fonts";
import { useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { ChatContainer, ChatForm, ChatMessages } from "@/components/ui/chat";
import { MessageInput } from "@/components/ui/message-input";
import { MessageList } from "@/components/ui/message-list";
import { type Message as ChatUIMessage } from "./ui/chat-message";

import { BotMessageSquare, RotateCcw, X } from "lucide-react";

// Typed against ai-sdk's own UIMessage (not the rendering-only ChatUIMessage
// type below) since useChat's state must satisfy UIMessage's strict,
// per-state tool-part union.
const initialMessages: UIMessage[] = [
	{
		id: "1",
		role: "assistant",
		parts: [
			{
				type: "text",
				text: "Hello! I can help you with anything about Jordan's portfolio — just ask!",
			},
		],
	},
];

export function ChatToggle() {
	const [isOpen, setIsOpen] = useState(false);
	const [input, setInput] = useState("");

	const { messages, sendMessage, status, stop, setMessages } = useChat({
		messages: initialMessages,
		transport: new DefaultChatTransport({ api: "/api/chat" }),
	});

	const isLoading = status === "submitted" || status === "streaming";

	const lastMessage = messages.at(-1);
	const isEmpty = messages.length === 0;
	const isTyping = lastMessage?.role === "user";

	const handleSubmit = (event?: { preventDefault?: () => void }) => {
		event?.preventDefault?.();
		if (!input.trim() || isLoading) return;
		sendMessage({ text: input });
		setInput("");
	};

	const MenuButton = ({
		icon,
		onClick,
		ariaLabel,
	}: {
		icon: React.ReactNode;
		onClick: () => void;
		ariaLabel: string;
	}) => (
		<button
			onClick={onClick}
			className="duration-200 text-neutral-400 hover:text-neutral-100"
			aria-label={ariaLabel}
		>
			{icon}
		</button>
	);

	return (
		<div
			style={{ right: "calc(2rem - (100vw - 100%))" }}
			className={`fixed bottom-[48px] z-50 ${sansSerifFont.className}`}
		>
			{/* Toggle Button */}
			{!isOpen && (
				<button
					onClick={() => setIsOpen(true)}
					className="chat-toggle-button bg-neutral-600 text-neutral-50 p-4 rounded-full shadow-lg hover:bg-neutral-700 transition-all duration-200"
					aria-label="Open chatbot"
				>
					<BotMessageSquare className="h-6 w-6" />
				</button>
			)}

			{isOpen && (
				<div
					style={{ maxWidth: "calc(100vw - 2 * (2rem))" }}
					className="w-96 min-w-48 min-h-96 max-h-[80vh] pt-12 pb-4 px-4 flex flex-col bg-neutral-950 border border-neutral-700 rounded-lg shadow-lg overflow-hidden ml-auto"
				>
					{/* Menu buttons */}
					<div className="absolute top-3 right-3 flex items-center gap-3 z-10">
						<MenuButton
							icon={<RotateCcw className="h-5 w-5" />}
							onClick={() => setMessages(initialMessages)}
							ariaLabel="Reset chatbot"
						/>
						<MenuButton
							icon={<X className="h-6 w-6" />}
							onClick={() => setIsOpen(false)}
							ariaLabel="Close chatbot"
						/>
					</div>

					{/* Chat */}
					<ChatContainer className="flex-1 overflow-hidden">
						<div className="overflow-y-auto max-h-full">
							{!isEmpty && (
								<ChatMessages
									messages={messages as unknown as ChatUIMessage[]}
								>
									<MessageList
										messages={messages as unknown as ChatUIMessage[]}
										isTyping={isTyping}
									/>
								</ChatMessages>
							)}
						</div>

						<ChatForm
							isPending={isLoading || isTyping}
							handleSubmit={handleSubmit}
						>
							{() => (
								<MessageInput
									className="max-h-32 duration-200"
									value={input}
									onChange={(e) => setInput(e.target.value)}
									stop={stop}
									isGenerating={isLoading}
								/>
							)}
						</ChatForm>
					</ChatContainer>
				</div>
			)}
		</div>
	);
}
