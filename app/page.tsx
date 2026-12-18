import { TodoApp } from "@/components/TodoApp";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col bg-zinc-50 px-4 py-12 font-sans dark:bg-black sm:px-6 lg:px-8">
      <TodoApp />
    </main>
  );
}
