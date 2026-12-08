import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { ImageCarousel, CarouselImage } from './ImageCarousel';

const sampleImages: CarouselImage[] = [
  { id: 's1', src: '/slide-1.jpg', webpSrc: '/slide-1.webp', alt: 'First highlight', caption: 'Slide One' },
  { id: 's2', src: '/slide-2.jpg', webpSrc: '/slide-2.webp', alt: 'Second highlight', caption: 'Slide Two' },
  { id: 's3', src: '/slide-3.jpg', webpSrc: '/slide-3.webp', alt: 'Third highlight', caption: 'Slide Three' },
];

describe('ImageCarousel', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible',
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('exposes ARIA carousel semantics, auto-advances every 5s, and loops infinitely', () => {
    render(<ImageCarousel images={sampleImages} interval={5000} ariaLabel="Community photos" />);

    const region = screen.getByRole('region', { name: 'Community photos' });
    expect(region).toHaveAttribute('aria-roledescription', 'carousel');
    expect(screen.getByText('Slide One')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByText('Slide Two')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByText('Slide Three')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByText('Slide One')).toBeInTheDocument();
  });

  it('pauses on hover, focus, hidden tab, and manual pause button, then resumes', () => {
    render(<ImageCarousel images={sampleImages} interval={5000} ariaLabel="Community photos" />);
    const region = screen.getByRole('region', { name: 'Community photos' });

    // Hover pauses autoplay
    fireEvent.mouseEnter(region);
    act(() => {
      vi.advanceTimersByTime(10000);
    });
    expect(screen.getByText('Slide One')).toBeInTheDocument();

    // Mouse leave resumes autoplay
    fireEvent.mouseLeave(region);
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByText('Slide Two')).toBeInTheDocument();

    // Focus inside carousel pauses autoplay, blur resumes
    fireEvent.focus(region);
    act(() => {
      vi.advanceTimersByTime(10000);
    });
    expect(screen.getByText('Slide Two')).toBeInTheDocument();
    fireEvent.blur(region, { relatedTarget: document.body });

    // Hidden browser tab pauses autoplay
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    act(() => {
      vi.advanceTimersByTime(10000);
    });
    expect(screen.getByText('Slide Two')).toBeInTheDocument();

    // Visible tab resumes
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByText('Slide Three')).toBeInTheDocument();

    // Keyboard pause button toggles pause
    const pauseBtn = screen.getByRole('button', { name: 'Pause slideshow' });
    fireEvent.click(pauseBtn);
    expect(screen.getByRole('button', { name: 'Resume slideshow' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('supports dot clicks, prev/next arrows, keyboard arrows, touch swipe, and restarts timer', () => {
    render(<ImageCarousel images={sampleImages} interval={5000} ariaLabel="Community photos" />);
    const region = screen.getByRole('region', { name: 'Community photos' });

    // Advance partway, then click Next — timer should reset cleanly (no immediate double advance)
    act(() => {
      vi.advanceTimersByTime(3500);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Next slide' }));
    expect(screen.getByText('Slide Two')).toBeInTheDocument();

    // Blur so focus pause does not mask the restarted timer check
    fireEvent.blur(region, { relatedTarget: document.body });
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(screen.getByText('Slide Two')).toBeInTheDocument();

    // Click dot 3
    fireEvent.click(screen.getByRole('tab', { name: /Go to slide 3/i }));
    expect(screen.getByText('Slide Three')).toBeInTheDocument();

    // Keyboard ArrowLeft moves back to Slide Two
    fireEvent.keyDown(region, { key: 'ArrowLeft' });
    expect(screen.getByText('Slide Two')).toBeInTheDocument();

    // Swipe left advances to Slide Three
    fireEvent.touchStart(region, { touches: [{ clientX: 200, clientY: 100 }] });
    fireEvent.touchEnd(region, { changedTouches: [{ clientX: 120, clientY: 104 }] });
    expect(screen.getByText('Slide Three')).toBeInTheDocument();
  });

  it('skips broken images and renders branded fallback when all images fail', () => {
    render(<ImageCarousel images={sampleImages.slice(0, 2)} interval={5000} ariaLabel="Community photos" />);

    const img1 = screen.getByAltText('First highlight');
    fireEvent.error(img1);
    expect(screen.getByText('Slide Two')).toBeInTheDocument();

    const img2 = screen.getByAltText('Second highlight');
    fireEvent.error(img2);
    expect(screen.getByTestId('carousel-fallback')).toBeInTheDocument();
  });

  it('hides dot indicators when showDots is false while keeping counter, arrows, and pause control', () => {
    render(
      <ImageCarousel
        images={sampleImages}
        interval={5000}
        tone="natural"
        showCaptions={false}
        showDots={false}
        ariaLabel="Community photos"
      />
    );

    expect(screen.queryAllByRole('tab')).toHaveLength(0);
    expect(screen.getByText('1 / 3')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Previous slide' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next slide' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pause slideshow' })).toBeInTheDocument();
  });

  it('supports clean overlay-free editorial mode with below-frame controls', () => {
    render(
      <ImageCarousel
        images={sampleImages}
        interval={5000}
        tone="clean"
        controlsPlacement="below"
        showCaptions={false}
        showDots={false}
        ariaLabel="Editorial highlights"
        frameClassName="aspect-[16/10] rounded-[24px]"
      />
    );

    const region = screen.getByRole('region', { name: 'Editorial highlights' });
    expect(region).toHaveAttribute('aria-roledescription', 'carousel');
    expect(screen.queryAllByRole('tab')).toHaveLength(0);
    expect(screen.getByText('1 / 3')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Next slide' }));
    expect(screen.getByText('2 / 3')).toBeInTheDocument();
  });
});
