export const fadeInUp = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0 },
}

export const revealOnScroll = {
  initial: 'hidden',
  whileInView: 'show',
  viewport: { once: true, margin: '-80px' },
  variants: fadeInUp,
  transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] },
}

export function staggerContainer(staggerDelay = 0.06) {
  return { hidden: {}, show: { transition: { staggerChildren: staggerDelay } } }
}

export const staggerChild = {
  hidden: { opacity: 0, y: 10 },
  show: { opacity: 1, y: 0 },
}

export const hoverLift = {
  whileHover: { y: -4, transition: { duration: 0.2 } },
}

export const pinPulse = {
  animate: { scale: [1, 1.15, 1] },
  transition: { duration: 2, repeat: Infinity, ease: 'easeInOut' },
}
