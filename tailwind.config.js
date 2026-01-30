/** @type {import('tailwindcss').Config} */
const { heroui } = require("@heroui/react");

export default {
    content: [
        "./index.html",
        "./src/**/*.{js,ts,jsx,tsx}",
        "./node_modules/@heroui/theme/dist/**/*.{js,ts,jsx,tsx}"
    ],
    theme: {
        extend: {
            fontFamily: {
                sans: ['"Inter"', 'sans-serif'],
            },
            colors: {
                neon: {
                    green: '#39ff14',
                    magenta: '#ff00ff',
                    cyan: '#00ffff',
                }
            }
        },
    },
    darkMode: "class",
    plugins: [heroui()],
}
