import React from 'react';
import Link from 'next/link';

export interface BreadcrumbItem {
  label: string;
  href?: string;
  active?: boolean;
}

interface BreadcrumbsProps {
  items: BreadcrumbItem[];
}

export default function Breadcrumbs({ items }: BreadcrumbsProps) {
  return (
    <nav className="flex mb-6 md:mb-8" aria-label="Breadcrumb">
      <ol className="flex flex-wrap items-center gap-y-1.5 text-xs sm:text-sm font-bold">
        <li className="inline-flex items-center whitespace-nowrap">
          <Link href="/" className="text-gray-400 hover:text-blue-600 transition-colors">
            홈
          </Link>
        </li>
        {items.map((item, index) => (
          <li key={index} className="inline-flex items-center whitespace-nowrap">
            <span className="mx-1.5 sm:mx-2 text-gray-300" aria-hidden="true">/</span>
            {item.href && !item.active ? (
              <Link href={item.href} className="text-gray-400 hover:text-blue-600 transition-colors">
                {item.label}
              </Link>
            ) : (
              <span className="text-gray-900" aria-current={item.active ? 'page' : undefined}>
                {item.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
