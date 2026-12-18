"use client";

import { useEffect, useMemo } from "react";
import {
  useAccount,
  useReadContract,
  useReadContracts,
  useWaitForTransactionReceipt,
  useWriteContract,
} from "wagmi";
import { bscTestnet } from "wagmi/chains";
import {
  TODO_ABI,
  TODO_CONTRACT_ADDRESS,
  type TodoTask,
} from "@/contracts/todo";

export function useTodoContract() {
  const { address, isConnected, chainId } = useAccount();
  const isWrongNetwork = isConnected && chainId !== bscTestnet.id;

  // 1. Fetch total task counter for the connected wallet
  const {
    data: taskCount,
    refetch: refetchCount,
    isLoading: isLoadingCount,
  } = useReadContract({
    address: TODO_CONTRACT_ADDRESS,
    abi: TODO_ABI,
    functionName: "taskCount",
    args: address ? [address] : undefined,
    chainId: bscTestnet.id,
    query: {
      enabled: Boolean(address),
    },
  });

  // 2. Prepare batch calls for tasks(address, 1..count)
  const taskContracts = useMemo(() => {
    if (!address || !taskCount || taskCount === BigInt(0)) return [];
    const total = Number(taskCount);
    return Array.from({ length: total }, (_, index) => ({
      address: TODO_CONTRACT_ADDRESS,
      abi: TODO_ABI,
      functionName: "tasks" as const,
      args: [address, BigInt(index + 1)] as const,
      chainId: bscTestnet.id,
    }));
  }, [address, taskCount]);

  // 3. Batch read via multicall
  const {
    data: rawTasks,
    refetch: refetchTasks,
    isLoading: isLoadingTasks,
  } = useReadContracts({
    contracts: taskContracts,
    query: {
      enabled: taskContracts.length > 0,
    },
  });

  // 4. Parse and filter out deleted tasks (id === 0n)
  const tasks: TodoTask[] = useMemo(() => {
    if (!rawTasks) return [];
    return rawTasks
      .filter((item) => item.status === "success" && item.result)
      .map((item) => {
        const [id, title, description, completed, createdAt, updatedAt] =
          item.result as readonly [
            bigint,
            string,
            string,
            boolean,
            bigint,
            bigint,
          ];
        return { id, title, description, completed, createdAt, updatedAt };
      })
      .filter((task) => task.id !== BigInt(0));
  }, [rawTasks]);

  // 5. Write contract & receipt watcher
  const {
    writeContractAsync,
    data: txHash,
    isPending: isWriting,
    error: writeError,
    reset: resetWrite,
  } = useWriteContract();

  const {
    isLoading: isConfirming,
    isSuccess: isConfirmed,
    error: receiptError,
  } = useWaitForTransactionReceipt({
    hash: txHash,
    chainId: bscTestnet.id,
  });

  // Auto-refresh on-chain data after transaction confirmation
  useEffect(() => {
    if (isConfirmed) {
      refetchCount();
      refetchTasks();
    }
  }, [isConfirmed, refetchCount, refetchTasks]);

  const createTask = async (title: string, description: string) => {
    if (!title.trim()) throw new Error("Title required");
    return writeContractAsync({
      address: TODO_CONTRACT_ADDRESS,
      abi: TODO_ABI,
      functionName: "createTask",
      args: [title.trim(), description],
      chainId: bscTestnet.id,
    });
  };

  const updateTask = async (
    taskId: bigint,
    title: string,
    description: string,
  ) => {
    if (!title.trim()) throw new Error("Title required");
    return writeContractAsync({
      address: TODO_CONTRACT_ADDRESS,
      abi: TODO_ABI,
      functionName: "updateTask",
      args: [taskId, title.trim(), description],
      chainId: bscTestnet.id,
    });
  };

  const toggleTask = async (taskId: bigint) => {
    return writeContractAsync({
      address: TODO_CONTRACT_ADDRESS,
      abi: TODO_ABI,
      functionName: "toggleTask",
      args: [taskId],
      chainId: bscTestnet.id,
    });
  };

  const deleteTask = async (taskId: bigint) => {
    return writeContractAsync({
      address: TODO_CONTRACT_ADDRESS,
      abi: TODO_ABI,
      functionName: "deleteTask",
      args: [taskId],
      chainId: bscTestnet.id,
    });
  };

  return {
    address,
    isConnected,
    isWrongNetwork,
    tasks,
    taskCount: taskCount ?? BigInt(0),
    isLoading: isLoadingCount || isLoadingTasks,
    isMutating: isWriting || isConfirming,
    txHash,
    isConfirmed,
    error: writeError || receiptError,
    resetWrite,
    refetch: () => {
      refetchCount();
      refetchTasks();
    },
    createTask,
    updateTask,
    toggleTask,
    deleteTask,
  };
}
