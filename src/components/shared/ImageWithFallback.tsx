import React, { useState, useEffect, useRef } from 'react';

export interface ImageWithFallbackProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  src?: string | null;
  fallbackSrc?: string;
  alt?: string;
  className?: string;
  containerClassName?: string;
}

export const ImageWithFallback: React.FC<ImageWithFallbackProps> = ({
  src,
  fallbackSrc = '/logo.png',
  alt = '',
  className = '',
  containerClassName = '',
  ...props
}) => {
  const [imgSrc, setImgSrc] = useState<string>(src || fallbackSrc);
  const [isLoading, setIsLoading] = useState<boolean>(Boolean(src));
  const [hasError, setHasError] = useState<boolean>(!src);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    if (!src) {
      setImgSrc(fallbackSrc);
      setIsLoading(false);
      setHasError(true);
      return;
    }
    setImgSrc(src);
    setIsLoading(true);
    setHasError(false);
  }, [src, fallbackSrc]);

  useEffect(() => {
    // Check if the image was already cached and loaded
    if (imgRef.current && imgRef.current.complete) {
      if (imgRef.current.naturalWidth > 0) {
        setIsLoading(false);
      } else if (!hasError && src) {
        setHasError(true);
        setIsLoading(false);
        setImgSrc(fallbackSrc);
      }
    }
  }, [imgSrc, hasError, src, fallbackSrc]);

  const handleError = () => {
    if (!hasError) {
      setHasError(true);
      setIsLoading(false);
      setImgSrc(fallbackSrc);
    }
  };

  const handleLoad = () => {
    setIsLoading(false);
  };

  return (
    <div className={`relative overflow-hidden ${containerClassName}`}>
      {/* Placeholder / Loading State */}
      {isLoading && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-gray-100/90 animate-pulse">
          <img
            src={fallbackSrc}
            alt="Loading placeholder"
            className="w-1/2 h-1/2 object-contain opacity-40 select-none pointer-events-none"
          />
        </div>
      )}

      {/* Main Image or Fallback Image */}
      <img
        {...props}
        ref={imgRef}
        src={imgSrc}
        alt={alt}
        onLoad={handleLoad}
        onError={handleError}
        className={`w-full h-full ${
          hasError ? 'object-contain p-1 bg-gray-50' : className
        } ${isLoading ? 'opacity-0' : 'opacity-100'} transition-opacity duration-200`}
      />
    </div>
  );
};

export default ImageWithFallback;
