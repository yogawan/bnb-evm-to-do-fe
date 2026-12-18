"use client";

import { useEffect, useState } from "react";
import { useConnect, useDisconnect, useSwitchChain } from "wagmi";
import { bscTestnet } from "wagmi/chains";
import { TODO_CONTRACT_ADDRESS, type TodoTask } from "@/contracts/todo";
import { useTodoContract } from "@/hooks/useTodoContract";

function formatAddress(addr: string) {
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

function formatTimestamp(seconds: bigint) {
  return new Date(Number(seconds) * 1000).toLocaleString();
}

export function TodoApp() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  const { connect, connectors, isPending: isConnecting } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChain, isPending: isSwitching } = useSwitchChain();

  const {
    address,
    isConnected,
    isWrongNetwork,
    tasks,
    isLoading,
    isMutating,
    txHash,
    isConfirmed,
    error,
    resetWrite,
    refetch,
    createTask,
    updateTask,
    toggleTask,
    deleteTask,
  } = useTodoContract();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [editingId, setEditingId] = useState<bigint | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || isMutating) return;
    setLocalError(null);
    resetWrite();
    try {
      await createTask(title, description);
      setTitle("");
      setDescription("");
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Transaction failed");
    }
  };

  const startEditing = (task: TodoTask) => {
    setEditingId(task.id);
    setEditTitle(task.title);
    setEditDescription(task.description);
    setLocalError(null);
  };

  const cancelEditing = () => {
    setEditingId(null);
    setEditTitle("");
    setEditDescription("");
  };

  const handleUpdate = async (e: React.FormEvent, taskId: bigint) => {
    e.preventDefault();
    if (!editTitle.trim() || isMutating) return;
    setLocalError(null);
    resetWrite();
    try {
      await updateTask(taskId, editTitle, editDescription);
      cancelEditing();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Transaction failed");
    }
  };

  const handleToggle = async (taskId: bigint) => {
    if (isMutating) return;
    setLocalError(null);
    resetWrite();
    try {
      await toggleTask(taskId);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Transaction failed");
    }
  };

  const handleDelete = async (taskId: bigint) => {
    if (isMutating) return;
    setLocalError(null);
    resetWrite();
    try {
      await deleteTask(taskId);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Transaction failed");
    }
  };

  const activeError = localError ?? error?.message ?? null;

  if (!mounted) {
    return (
      <div className="mx-auto w-full max-w-2xl rounded-2xl border border-zinc-200 bg-white p-8 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
        <p className="text-sm text-zinc-500">Loading wallet state...</p>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6">
      <header className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
              BNB Testnet Todo
            </h1>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Contract:{" "}
              <a
                href={`https://testnet.bscscan.com/address/${TODO_CONTRACT_ADDRESS}`}
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono underline hover:text-zinc-700 dark:hover:text-zinc-200"
              >
                {formatAddress(TODO_CONTRACT_ADDRESS)}
              </a>{" "}
              (Chain ID: {bscTestnet.id})
            </p>
          </div>

          {!isConnected ? (
            <button
              type="button"
              disabled={isConnecting || connectors.length === 0}
              onClick={() => {
                const connector = connectors[0];
                if (connector) connect({ connector });
              }}
              className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isConnecting ? "Connecting..." : "Connect Wallet"}
            </button>
          ) : (
            <div className="flex items-center gap-3">
              <span className="rounded-lg bg-zinc-100 px-3 py-1.5 font-mono text-xs text-zinc-800 dark:bg-zinc-900 dark:text-zinc-200">
                {address ? formatAddress(address) : ""}
              </span>
              <button
                type="button"
                onClick={() => disconnect()}
                className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-900"
              >
                Disconnect
              </button>
            </div>
          )}
        </div>
      </header>

      {!isConnected && (
        <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Connect your wallet on BNB Smart Chain Testnet to manage your
            on-chain tasks. Make sure you have a small amount of{" "}
            <span className="font-semibold">tBNB</span> for gas fees.
          </p>
        </div>
      )}

      {isConnected && isWrongNetwork && (
        <div className="flex flex-col items-center gap-4 rounded-2xl border border-amber-300 bg-amber-50 p-6 text-center dark:border-amber-800 dark:bg-amber-950/40">
          <p className="text-sm font-medium text-amber-900 dark:text-amber-200">
            Wrong network detected. Please switch to BNB Smart Chain Testnet
            (Chain ID {bscTestnet.id}).
          </p>
          <button
            type="button"
            disabled={isSwitching}
            onClick={() => switchChain({ chainId: bscTestnet.id })}
            className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-amber-400 disabled:opacity-50"
          >
            {isSwitching
              ? "Switching..."
              : `Switch to BSC Testnet (Chain ${bscTestnet.id})`}
          </button>
        </div>
      )}

      {isConnected && !isWrongNetwork && (
        <>
          <form
            onSubmit={handleCreate}
            className="space-y-3 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-950"
          >
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              New Task
            </h2>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Task title (required)"
              disabled={isMutating}
              className="w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-2 text-sm text-zinc-900 outline-none focus:border-amber-500 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-100"
            />
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Description (optional)"
              disabled={isMutating}
              className="w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-2 text-sm text-zinc-900 outline-none focus:border-amber-500 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-100"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="submit"
                disabled={isMutating || !title.trim()}
                className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isMutating ? "Processing..." : "Add Task"}
              </button>
            </div>
          </form>

          {txHash && (
            <div className="flex items-center justify-between rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-3 text-xs dark:border-zinc-800 dark:bg-zinc-900">
              <span className="text-zinc-700 dark:text-zinc-300">
                {isMutating
                  ? "Confirming transaction on BSC Testnet..."
                  : isConfirmed
                    ? "Transaction confirmed!"
                    : "Transaction submitted:"}
              </span>
              <a
                href={`https://testnet.bscscan.com/tx/${txHash}`}
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono text-amber-600 underline dark:text-amber-400"
              >
                {formatAddress(txHash)}
              </a>
            </div>
          )}

          {activeError && (
            <div className="flex items-start justify-between gap-3 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
              <span className="break-words">{activeError}</span>
              <button
                type="button"
                onClick={() => {
                  setLocalError(null);
                  resetWrite();
                }}
                className="shrink-0 font-semibold underline"
              >
                Dismiss
              </button>
            </div>
          )}

          <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Your Tasks ({tasks.length})
              </h2>
              <button
                type="button"
                onClick={refetch}
                disabled={isLoading || isMutating}
                className="text-xs font-medium text-zinc-500 underline hover:text-zinc-800 disabled:opacity-50 dark:text-zinc-400 dark:hover:text-zinc-200"
              >
                Refresh
              </button>
            </div>

            {isLoading ? (
              <p className="py-6 text-center text-sm text-zinc-500">
                Loading tasks...
              </p>
            ) : tasks.length === 0 ? (
              <p className="py-6 text-center text-sm text-zinc-500">
                No tasks yet. Create your first on-chain task above.
              </p>
            ) : (
              <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {tasks.map((task) => {
                  const isEditing = editingId === task.id;
                  return (
                    <li
                      key={task.id.toString()}
                      className="py-4 first:pt-0 last:pb-0"
                    >
                      {isEditing ? (
                        <form
                          onSubmit={(e) => handleUpdate(e, task.id)}
                          className="space-y-2"
                        >
                          <input
                            type="text"
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            disabled={isMutating}
                            placeholder="Task title (required)"
                            className="w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 text-sm outline-none focus:border-amber-500 dark:border-zinc-700"
                          />
                          <input
                            type="text"
                            value={editDescription}
                            onChange={(e) => setEditDescription(e.target.value)}
                            disabled={isMutating}
                            placeholder="Description (optional)"
                            className="w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 text-sm outline-none focus:border-amber-500 dark:border-zinc-700"
                          />
                          <div className="flex gap-2">
                            <button
                              type="submit"
                              disabled={isMutating || !editTitle.trim()}
                              className="rounded-lg bg-amber-500 px-3 py-1 text-xs font-semibold text-zinc-950 disabled:opacity-50"
                            >
                              {isMutating ? "Saving..." : "Save"}
                            </button>
                            <button
                              type="button"
                              disabled={isMutating}
                              onClick={cancelEditing}
                              className="rounded-lg border border-zinc-300 px-3 py-1 text-xs font-medium dark:border-zinc-700"
                            >
                              Cancel
                            </button>
                          </div>
                        </form>
                      ) : (
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex items-start gap-3">
                            <input
                              type="checkbox"
                              checked={task.completed}
                              disabled={isMutating}
                              onChange={() => handleToggle(task.id)}
                              className="mt-1 h-4 w-4 cursor-pointer accent-amber-500 disabled:cursor-not-allowed"
                            />
                            <div>
                              <p
                                className={`text-sm font-medium ${
                                  task.completed
                                    ? "text-zinc-400 line-through dark:text-zinc-500"
                                    : "text-zinc-900 dark:text-zinc-100"
                                }`}
                              >
                                {task.title}
                              </p>
                              {task.description && (
                                <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400">
                                  {task.description}
                                </p>
                              )}
                              <p className="mt-1 text-[11px] text-zinc-400 dark:text-zinc-500">
                                Updated: {formatTimestamp(task.updatedAt)}
                              </p>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            <button
                              type="button"
                              disabled={isMutating}
                              onClick={() => startEditing(task)}
                              className="rounded-md border border-zinc-300 px-2.5 py-1 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-900"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              disabled={isMutating}
                              onClick={() => handleDelete(task.id)}
                              className="rounded-md border border-red-200 px-2.5 py-1 text-xs font-medium text-red-600 transition hover:bg-red-50 disabled:opacity-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
