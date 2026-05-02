import React from "react";
import Link from "next/link";

const Navbar = () => {
  return (
    <header className="py-6 px-8 sm:px-16 flex justify-between items-center border-b border-gray-200 dark:border-gray-700">
      <div className="flex items-center gap-2">
        <div className="bg-blue-600 text-white px-4 py-2 rounded-lg text-xl font-bold">
          X
        </div>
        <h1 className="text-2xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-blue-600 to-purple-600">
          ClassroomX
        </h1>
      </div>
      <div className="flex items-center gap-6">
        <nav>
          <ul className="flex gap-6">
            <li>
              <a
                href="#features"
                className="hover:text-blue-600 transition-colors"
              >
                Features
              </a>
            </li>
            <li>
              <a
                href="#pricing"
                className="hover:text-blue-600 transition-colors"
              >
                Pricing
              </a>
            </li>
            <li>
              <a href="#about" className="hover:text-blue-600 transition-colors">
                About
              </a>
            </li>
          </ul>
        </nav>
        <div className="flex items-center gap-3">
          <Link
            href="/auth/signin"
            className="px-4 py-2 text-blue-600 hover:text-blue-700 transition-colors font-medium"
          >
            Sign In
          </Link>
          <Link
            href="/auth/signup"
            className="px-4 py-2 bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-lg hover:from-blue-700 hover:to-purple-700 transition-all duration-200 font-medium shadow-md hover:shadow-lg"
          >
            Sign Up
          </Link>
        </div>
      </div>
    </header>
  );
};

export default Navbar;
