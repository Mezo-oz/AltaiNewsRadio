interface SourcesSectionProps {
  categories: string[];
}

export function SourcesSection({ categories }: SourcesSectionProps) {
  return (
    <div className="bg-[#0a0e1a] border border-gray-800/50 rounded p-4">
      <div className="flex items-center justify-between text-xs uppercase tracking-wider mb-3">
        <span className="text-gray-600">Sources Used</span>
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
          <span className="text-blue-400">{categories.length} Categories</span>
        </div>
      </div>

      {categories.length > 0 ? (
        <>
          <div className="flex flex-wrap gap-2 mb-2">
            {categories.map((category) => (
              <div
                key={category}
                className="flex items-center gap-2 bg-gray-800/30 rounded px-3 py-1.5"
              >
                <div className="w-1.5 h-1.5 rounded-full bg-blue-500"></div>
                <span className="text-xs text-gray-300">{category}</span>
              </div>
            ))}
          </div>
          <p className="text-[10px] text-gray-600">Multiple reports may reinforce the same source category.</p>
        </>
      ) : (
        <p className="text-xs text-gray-500 italic">Source attribution pending</p>
      )}
    </div>
  );
}
