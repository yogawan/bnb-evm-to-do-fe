# Panduan Integrasi Smart Contract `Todo` ke Next.js

Dokumen ini berisi spesifikasi lengkap, arsitektur integrasi, ABI, dan contoh implementasi **Smart Contract `Todo`** ke aplikasi **Next.js (App Router)** menggunakan **Wagmi v2 + Viem v2 + TanStack Query**.

> Dokumen ini dirancang agar mudah dibaca oleh **Frontend Engineer** maupun **AI Coding Agent** (Cursor, Claude Code, Copilot, Antigravity, dll) sebagai konteks tunggal (*single source of truth*).

---

## 1. Informasi Deployment & Jaringan

| Parameter | Nilai |
| --- | --- |
| **Contract Name** | `Todo` (`src/Todo.sol`) |
| **Network** | BNB Smart Chain Testnet (`bscTestnet`) |
| **Chain ID** | `97` |
| **Contract Address** | `0x095D5e101E0197DB267b82Fc31548fF32e567B84` |
| **RPC URL** | `https://data-seed-prebsc-1-s1.bnbchain.org:8545` |
| **Native Token** | `tBNB` (18 decimals) |
| **Block Explorer** | https://testnet.bscscan.com/address/0x095D5e101E0197DB267b82Fc31548fF32e567B84 |
| **Solidity Version** | `0.8.24` (EVM: `paris`) |

---

## 2. Catatan Penting & Perilaku Kontrak (Wajib Dipahami FE & AI Agent)

Sebelum menulis kode UI/hooks, perhatikan 5 perilaku spesifik dari `Todo.sol`:

1. **Data terisolasi per Wallet (`msg.sender` / `address`)**
   - Setiap user memiliki daftar task masing-masing (`mapping(address => mapping(uint256 => Task))`).
   - User harus terhubung ke wallet (MetaMask / WalletConnect / dll) di jaringan **BSC Testnet (Chain ID `97`)**.

2. **JANGAN pakai `getTask()` / `getTaskCount()` tanpa `account` (Gunakan `tasks()` & `taskCount()`)**
   - Fungsi `getTask(taskId)` dan `getTaskCount()` memakai `msg.sender` di dalam kontrak. Jika dipanggil lewat `readContract` tanpa parameter `account: userAddress`, `msg.sender` akan terbaca sebagai `0x0000...0000` sehingga hasilnya selalu `0` / revert.
   - **Solusi yang direkomendasikan**: Gunakan public getter mapping `taskCount(address)` dan `tasks(address, uint256)` karena menerima alamat user secara eksplisit, aman untuk `multicall`, dan tidak bergantung pada `msg.sender`.

3. **Cara Fetch Semua Task (Tidak Ada `getAllTasks()`)**
   - Kontrak tidak memiliki fungsi `getAllTasks()`.
   - `id` task bersifat **1-indexed** (`1`, `2`, ..., `taskCount`).
   - Saat task dihapus dengan `deleteTask(taskId)`, data di `tasks[user][taskId]` di-reset ke nilai default (`id = 0`, `title = ""`), **sedangkan `taskCount` TIDAK berkurang**.
   - **Cara fetch yang benar**:
     1. Baca `count = taskCount(userAddress)`.
     2. Jika `count === 0n`, return `[]`.
     3. Lakukan batch read (`useReadContracts` / `multicall`) ke `tasks(userAddress, id)` untuk `id = 1` sampai `count`.
     4. **Filter out** task yang `id === 0n` (karena itu task yang sudah dihapus).
     - *Catatan*: Jangan loop memanggil `getTask(id)` karena `getTask(id)` akan **revert** (`"Task not found"`) pada ID yang sudah dihapus.

4. **Format Timestamp**
   - `createdAt` dan `updatedAt` bertipe `uint256` dalam **detik (Unix seconds)**.
   - Konversi ke JavaScript `Date`: `new Date(Number(task.createdAt) * 1000)`.

5. **Validasi & Error Revert Kontrak**
   - `createTask(title, description)` -> revert `"Title required"` jika `title` kosong (`""`). `description` boleh kosong.
   - `updateTask(taskId, title, description)` -> revert `"Task not found"` jika task tidak ada/sudah dihapus, atau `"Title required"` jika `title` kosong.
   - `toggleTask(taskId)` -> revert `"Task not found"` jika task tidak ada/sudah dihapus.
   - `deleteTask(taskId)` -> revert `"Task not found"` jika task tidak ada/sudah dihapus.

---

## 3. Instalasi & Environment Variables (Next.js)

Install dependencies di project Next.js:

```bash
npm install wagmi viem @tanstack/react-query
```

Tambahkan ke `.env.local`:

```env
NEXT_PUBLIC_TODO_CONTRACT_ADDRESS=0x095D5e101E0197DB267b82Fc31548fF32e567B84
NEXT_PUBLIC_BSC_TESTNET_RPC=https://data-seed-prebsc-1-s1.bnbchain.org:8545
```

---

## 4. Contract ABI & Types (`src/contracts/todo.ts`)

Simpan file ini di project Next.js. ABI menggunakan `as const` agar TypeScript dan Wagmi v2 mendapatkan *full type inference* secara otomatis.

```ts
export const TODO_CONTRACT_ADDRESS = (process.env
  .NEXT_PUBLIC_TODO_CONTRACT_ADDRESS ??
  "0x095D5e101E0197DB267b82Fc31548fF32e567B84") as `0x${string}`;

export interface TodoTask {
  id: bigint;
  title: string;
  description: string;
  completed: boolean;
  createdAt: bigint;
  updatedAt: bigint;
}

export const TODO_ABI = [
  {
    type: "function",
    name: "createTask",
    inputs: [
      { name: "title", type: "string", internalType: "string" },
      { name: "description", type: "string", internalType: "string" },
    ],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "deleteTask",
    inputs: [{ name: "taskId", type: "uint256", internalType: "uint256" }],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "getTask",
    inputs: [{ name: "taskId", type: "uint256", internalType: "uint256" }],
    outputs: [
      {
        name: "",
        type: "tuple",
        internalType: "struct Todo.Task",
        components: [
          { name: "id", type: "uint256", internalType: "uint256" },
          { name: "title", type: "string", internalType: "string" },
          { name: "description", type: "string", internalType: "string" },
          { name: "completed", type: "bool", internalType: "bool" },
          { name: "createdAt", type: "uint256", internalType: "uint256" },
          { name: "updatedAt", type: "uint256", internalType: "uint256" },
        ],
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "getTaskCount",
    inputs: [],
    outputs: [{ name: "", type: "uint256", internalType: "uint256" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "taskCount",
    inputs: [{ name: "", type: "address", internalType: "address" }],
    outputs: [{ name: "", type: "uint256", internalType: "uint256" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "tasks",
    inputs: [
      { name: "", type: "address", internalType: "address" },
      { name: "", type: "uint256", internalType: "uint256" },
    ],
    outputs: [
      { name: "id", type: "uint256", internalType: "uint256" },
      { name: "title", type: "string", internalType: "string" },
      { name: "description", type: "string", internalType: "string" },
      { name: "completed", type: "bool", internalType: "bool" },
      { name: "createdAt", type: "uint256", internalType: "uint256" },
      { name: "updatedAt", type: "uint256", internalType: "uint256" },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "toggleTask",
    inputs: [{ name: "taskId", type: "uint256", internalType: "uint256" }],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "updateTask",
    inputs: [
      { name: "taskId", type: "uint256", internalType: "uint256" },
      { name: "title", type: "string", internalType: "string" },
      { name: "description", type: "string", internalType: "string" },
    ],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "event",
    name: "TaskCompleted",
    inputs: [
      { name: "user", type: "address", indexed: true, internalType: "address" },
      { name: "taskId", type: "uint256", indexed: true, internalType: "uint256" },
      { name: "completed", type: "bool", indexed: false, internalType: "bool" },
    ],
    anonymous: false,
  },
  {
    type: "event",
    name: "TaskCreated",
    inputs: [
      { name: "user", type: "address", indexed: true, internalType: "address" },
      { name: "taskId", type: "uint256", indexed: true, internalType: "uint256" },
    ],
    anonymous: false,
  },
  {
    type: "event",
    name: "TaskDeleted",
    inputs: [
      { name: "user", type: "address", indexed: true, internalType: "address" },
      { name: "taskId", type: "uint256", indexed: true, internalType: "uint256" },
    ],
    anonymous: false,
  },
  {
    type: "event",
    name: "TaskUpdated",
    inputs: [
      { name: "user", type: "address", indexed: true, internalType: "address" },
      { name: "taskId", type: "uint256", indexed: true, internalType: "uint256" },
    ],
    anonymous: false,
  },
] as const;
```

---

## 5. Setup Wagmi & Provider (Next.js App Router)

### `src/config/wagmi.ts`

```ts
import { http, createConfig } from "wagmi";
import { bscTestnet } from "wagmi/chains";
import { injected } from "wagmi/connectors";

export const wagmiConfig = createConfig({
  chains: [bscTestnet],
  connectors: [injected()],
  transports: {
    [bscTestnet.id]: http(
      process.env.NEXT_PUBLIC_BSC_TESTNET_RPC ??
        "https://data-seed-prebsc-1-s1.bnbchain.org:8545"
    ),
  },
  ssr: true,
});
```

### `src/components/Web3Provider.tsx`

```tsx
"use client";

import { useState, type ReactNode } from "react";
import { WagmiProvider } from "wagmi";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { wagmiConfig } from "@/config/wagmi";

export function Web3Provider({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => new QueryClient());

  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </WagmiProvider>
  );
}
```

Pasang `<Web3Provider>` di `src/app/layout.tsx`:

```tsx
import { Web3Provider } from "@/components/Web3Provider";

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <Web3Provider>{children}</Web3Provider>
      </body>
    </html>
  );
}
```

---

## 6. Custom Hook Integrasi (`src/hooks/useTodoContract.ts`)

Hook ini menangani:
- Membaca jumlah task (`taskCount`)
- Batch-reading seluruh task via `multicall` (`useReadContracts`)
- Memfilter task yang sudah dihapus (`id === 0n`)
- Menulis transaksi (`createTask`, `updateTask`, `toggleTask`, `deleteTask`)
- Menunggu konfirmasi block (`useWaitForTransactionReceipt`) dan otomatis me-refresh list task setelah transaksi sukses.

```tsx
"use client";

import { useEffect, useMemo } from "react";
import {
  useAccount,
  useReadContract,
  useReadContracts,
  useWriteContract,
  useWaitForTransactionReceipt,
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

  // 1. Ambil total counter task milik user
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

  // 2. Siapkan list call tasks(address, 1..count)
  const taskContracts = useMemo(() => {
    if (!address || !taskCount || taskCount === 0n) return [];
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

  // 4. Parse & filter task yang belum dihapus (id !== 0n)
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
      .filter((task) => task.id !== 0n);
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

  // Auto-refresh data setelah transaksi confirmed on-chain
  useEffect(() => {
    if (isConfirmed) {
      refetchCount();
      refetchTasks();
    }
  }, [isConfirmed, refetchCount, refetchTasks]);

  // Action helpers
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
    description: string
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
    taskCount: taskCount ?? 0n,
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
```

---

## 7. Contoh Penggunaan di Komponen UI

```tsx
"use client";

import { useState } from "react";
import { useConnect, useDisconnect, useSwitchChain } from "wagmi";
import { bscTestnet } from "wagmi/chains";
import { useTodoContract } from "@/hooks/useTodoContract";

export function TodoApp() {
  const { connect, connectors } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChain } = useSwitchChain();

  const {
    address,
    isConnected,
    isWrongNetwork,
    tasks,
    isLoading,
    isMutating,
    createTask,
    toggleTask,
    deleteTask,
  } = useTodoContract();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");

  if (!isConnected) {
    return (
      <button onClick={() => connect({ connector: connectors[0] })}>
        Connect Wallet
      </button>
    );
  }

  if (isWrongNetwork) {
    return (
      <button onClick={() => switchChain({ chainId: bscTestnet.id })}>
        Switch to BSC Testnet (Chain 97)
      </button>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await createTask(title, description);
    setTitle("");
    setDescription("");
  };

  return (
    <div>
      <div>
        <span>Connected: {address}</span>
        <button onClick={() => disconnect()}>Disconnect</button>
      </div>

      <form onSubmit={handleSubmit}>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Task title (wajib)"
          disabled={isMutating}
        />
        <input
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Description (opsional)"
          disabled={isMutating}
        />
        <button type="submit" disabled={isMutating || !title.trim()}>
          {isMutating ? "Processing..." : "Add Task"}
        </button>
      </form>

      {isLoading ? (
        <p>Loading tasks...</p>
      ) : (
        <ul>
          {tasks.map((task) => (
            <li key={task.id.toString()}>
              <input
                type="checkbox"
                checked={task.completed}
                disabled={isMutating}
                onChange={() => toggleTask(task.id)}
              />
              <strong>{task.title}</strong> - {task.description}
              <small>
                {" "}
                ({new Date(Number(task.updatedAt) * 1000).toLocaleString()})
              </small>
              <button
                disabled={isMutating}
                onClick={() => deleteTask(task.id)}
              >
                Delete
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
```

---

## 8. Checklist untuk AI Coding Agent (FE)

Jika file ini diberikan ke AI Coding Agent untuk mengimplementasikan fitur To-Do di repo Next.js, pastikan hal berikut terpenuhi:

- [ ] Semua komponen yang memakai Wagmi/React Query hooks diberi directive `"use client"`.
- [ ] Selalu cek `isWrongNetwork` (`chainId !== 97`) dan sediakan tombol `switchChain({ chainId: 97 })` sebelum user melakukan transaksi write.
- [ ] Validasi input `title.trim().length > 0` di UI sebelum memanggil `createTask` atau `updateTask` agar tidak membuang gas karena revert `"Title required"`.
- [ ] Gunakan `tasks(address, id)` via `useReadContracts` (multicall) dan filter `task.id !== 0n` untuk menampilkan list task. Jangan memanggil `getTask(id)` dalam loop.
- [ ] Tampilkan loading state saat `isWriting || isConfirming` dan disable tombol aksi agar user tidak mengirim transaksi ganda.
- [ ] Pastikan user memiliki saldo `tBNB` di wallet untuk membayar gas fee di BSC Testnet.
