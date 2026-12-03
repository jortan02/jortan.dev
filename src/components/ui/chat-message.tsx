"use client";

import React, { useMemo, useState } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { motion } from "framer-motion";
import { Ban, ChevronRight, Code2, Loader2 } from "lucide-react";

import { cn } from "@/lib/utils";
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { MarkdownRenderer } from "@/components/ui/markdown-renderer";

const chatBubbleVariants = cva(
	"group/message relative break-words rounded-lg p-3 text-sm sm:max-w-[70%]",
	{
		variants: {
			isUser: {
				true: "bg-primary text-primary-foreground",
				false: "bg-muted text-foreground",
			},
			animation: {
				none: "",
				slide: "duration-300 animate-in fade-in-0",
				scale: "duration-300 animate-in fade-in-0 zoom-in-75",
				fade: "duration-500 animate-in fade-in-0",
			},
		},
		compoundVariants: [
			{
				isUser: true,
				animation: "slide",
				class: "slide-in-from-right",
			},
			{
				isUser: false,
				animation: "slide",
				class: "slide-in-from-left",
			},
			{
				isUser: true,
				animation: "scale",
				class: "origin-bottom-right",
			},
			{
				isUser: false,
				animation: "scale",
				class: "origin-bottom-left",
			},
		],
	}
);

type Animation = VariantProps<typeof chatBubbleVariants>["animation"];

export type ToolPartState =
	| "input-streaming"
	| "input-available"
	| "output-available"
	| "output-error";

export interface ToolPart {
	type: `tool-${string}`;
	toolCallId: string;
	state: ToolPartState;
	input?: unknown;
	output?: unknown;
	errorText?: string;
}

interface ReasoningPart {
	type: "reasoning";
	text: string;
}

interface TextPart {
	type: "text";
	text: string;
}

type MessagePart = TextPart | ReasoningPart | ToolPart;

export interface Message {
	id: string;
	role: "system" | "user" | "assistant";
	parts: MessagePart[];
	createdAt?: Date;
}

export interface ChatMessageProps extends Message {
	showTimeStamp?: boolean;
	animation?: Animation;
	actions?: React.ReactNode;
}

export function textFromParts(parts: MessagePart[]): string {
	return parts
		.filter((part): part is TextPart => part.type === "text")
		.map((part) => part.text)
		.join("");
}

export const ChatMessage: React.FC<ChatMessageProps> = ({
	role,
	parts,
	createdAt,
	showTimeStamp = false,
	animation = "scale",
	actions,
}) => {
	// Group consecutive tool parts together to render them in a single block
	const processedParts = useMemo(() => {
		const result: (
			| MessagePart
			| { type: "group"; toolParts: ToolPart[] }
		)[] = [];

		for (const part of parts) {
			const lastPart = result[result.length - 1];

			if (
				part.type.startsWith("tool-") &&
				lastPart &&
				lastPart.type === "group"
			) {
				lastPart.toolParts.push(part as ToolPart);
			} else if (part.type.startsWith("tool-")) {
				result.push({
					type: "group",
					toolParts: [part as ToolPart],
				});
			} else {
				result.push(part);
			}
		}
		return result;
	}, [parts]);

	const isUser = role === "user";

	const formattedTime = createdAt?.toLocaleTimeString("en-US", {
		hour: "2-digit",
		minute: "2-digit",
	});

	if (isUser) {
		return (
			<div
				className={cn(
					"flex flex-col",
					isUser ? "items-end" : "items-start"
				)}
			>
				<div className={cn(chatBubbleVariants({ isUser, animation }))}>
					<MarkdownRenderer>{textFromParts(parts)}</MarkdownRenderer>
				</div>

				{showTimeStamp && createdAt ? (
					<time
						dateTime={createdAt.toISOString()}
						className={cn(
							"mt-1 block px-1 text-xs opacity-50",
							animation !== "none" &&
								"duration-500 animate-in fade-in-0"
						)}
					>
						{formattedTime}
					</time>
				) : null}
			</div>
		);
	}

	return (
		<div className="flex w-full flex-col items-start">
			{processedParts.map((part, index) => {
				const isLastPart = index === processedParts.length - 1;

				if (part.type === "text") {
					return (
						<div
							className={cn("w-full", !isLastPart && "mb-2")}
							key={`text-${index}`}
						>
							<div
								className={cn(
									chatBubbleVariants({
										isUser,
										animation,
									})
								)}
							>
								<MarkdownRenderer>
									{part.text}
								</MarkdownRenderer>
								{actions ? (
									<div className="absolute -bottom-4 right-2 flex space-x-1 rounded-lg border bg-background p-1 text-foreground opacity-0 transition-opacity group-hover/message:opacity-100">
										{actions}
									</div>
								) : null}
							</div>
						</div>
					);
				}
				if (part.type === "reasoning") {
					return (
						<div
							key={`reasoning-${index}`}
							className={cn(!isLastPart && "mb-2")}
						>
							<ReasoningBlock part={part} />
						</div>
					);
				}
				if (part.type === "group") {
					return (
						<div
							key={`tool-group-${index}`}
							className={cn(!isLastPart && "mb-2")}
						>
							<ToolCall toolParts={part.toolParts} />
						</div>
					);
				}
				return null;
			})}
			{showTimeStamp && createdAt && (
				<time
					dateTime={createdAt.toISOString()}
					className={cn(
						"mt-1 block px-1 text-xs opacity-50",
						animation !== "none" &&
							"duration-500 animate-in fade-in-0"
					)}
				>
					{formattedTime}
				</time>
			)}
		</div>
	);
};

const ReasoningBlock = ({ part }: { part: ReasoningPart }) => {
	const [isOpen, setIsOpen] = useState(false);

	return (
		<div className="flex flex-col items-start sm:max-w-[70%]">
			<Collapsible
				open={isOpen}
				onOpenChange={setIsOpen}
				className="group w-full overflow-hidden rounded-lg border bg-muted/50"
			>
				<div className="flex items-center p-2">
					<CollapsibleTrigger asChild>
						<button className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
							<ChevronRight className="h-4 w-4 transition-transform group-data-[state=open]:rotate-90" />
							<span>Thinking</span>
						</button>
					</CollapsibleTrigger>
				</div>
				<CollapsibleContent forceMount>
					<motion.div
						initial={false}
						animate={isOpen ? "open" : "closed"}
						variants={{
							open: { height: "auto", opacity: 1 },
							closed: { height: 0, opacity: 0 },
						}}
						transition={{
							duration: 0.3,
							ease: [0.04, 0.62, 0.23, 0.98],
						}}
						className="border-t"
					>
						<div className="p-2">
							<div className="whitespace-pre-wrap text-xs">
								{part.text}
							</div>
						</div>
					</motion.div>
				</CollapsibleContent>
			</Collapsible>
		</div>
	);
};

function toolNameOf(part: ToolPart): string {
	return part.type.slice("tool-".length);
}

function ToolCall({ toolParts }: { toolParts: ToolPart[] }) {
	if (!toolParts.length) return null;

	const runningParts = toolParts.filter(
		(part) =>
			part.state === "input-streaming" || part.state === "input-available"
	);

	// If any tool is running, display the "in-progress" state.
	if (runningParts.length > 0) {
		const totalTools = toolParts.length;
		const firstToolName = toolNameOf(runningParts[0]);
		const remainingTools = totalTools - 1;

		return (
			<div className="flex items-center gap-2 rounded-lg border bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
				<Loader2 className="h-4 w-4 animate-spin" />
				<span>
					{totalTools > 1 ? (
						<>
							Calling{" "}
							<span className="font-mono">
								{"`"}
								{firstToolName}
								{"`"}
							</span>
							{remainingTools > 0 &&
								` + ${remainingTools} more...`}
						</>
					) : (
						<>
							Calling{" "}
							<span className="font-mono">
								{"`"}
								{toolNameOf(toolParts[0])}
								{"`"}
							</span>
							...
						</>
					)}
				</span>
			</div>
		);
	}

	// If no tools are running, show a consolidated "completed" or "cancelled" message.
	const cancelledTools = toolParts.filter(
		(part) =>
			part.state === "output-available" &&
			(part.output as { __cancelled?: boolean } | undefined)?.__cancelled
	).length;
	const totalTools = toolParts.length;
	const firstToolName = toolNameOf(toolParts[0]);
	const remainingTools = totalTools - 1;

	// All tools were cancelled
	if (cancelledTools === totalTools) {
		return (
			<div className="flex items-center gap-2 rounded-lg border bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
				<Ban className="h-4 w-4" />
				<span>
					{totalTools > 1 ? (
						<>
							Cancelled{" "}
							<span className="font-mono">
								{"`"}
								{firstToolName}
								{"`"}
							</span>
							{remainingTools > 0 && ` + ${remainingTools} more`}
						</>
					) : (
						<>
							Cancelled{" "}
							<span className="font-mono">
								{"`"}
								{firstToolName}
								{"`"}
							</span>
						</>
					)}
				</span>
			</div>
		);
	}

	// All tools completed
	return (
		<div className="flex items-center gap-2 rounded-lg border bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
			<Code2 className="h-4 w-4" />
			<span>
				{totalTools > 1 ? (
					<>
						<span className="font-mono">
							{"`"}
							{firstToolName}
							{"`"}
						</span>
						{remainingTools > 0 &&
							` + ${remainingTools} more completed`}
					</>
				) : (
					<>
						<span className="font-mono">
							{"`"}
							{firstToolName}
							{"`"}
						</span>{" "}
						completed
					</>
				)}
			</span>
		</div>
	);
}
