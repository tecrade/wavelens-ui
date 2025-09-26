import { useState, useEffect, useRef } from 'react'
import './App.css'

function App() {
  const [isWebcamActive, setIsWebcamActive] = useState(false)
  const [error, setError] = useState(null)
  const [currentTime, setCurrentTime] = useState(new Date())
  const [weather, setWeather] = useState(null)
  const [weatherLoading, setWeatherLoading] = useState(false)
  const [weatherError, setWeatherError] = useState(null)
  const [userLocation, setUserLocation] = useState(null)
  const [locationError, setLocationError] = useState(null)
  const [carouselVisible, setCarouselVisible] = useState(false)
  const [carouselIndex, setCarouselIndex] = useState(0)
  const [gestureConnected, setGestureConnected] = useState(false)
  const [gestureError, setGestureError] = useState(null)
  const wsRef = useRef(null)
  const lastGestureRef = useRef({ command: '', timestamp: 0 })
  const [news, setNews] = useState([])
  const [draggedWidget, setDraggedWidget] = useState(null)
  const [widgetPositions, setWidgetPositions] = useState({
    datetime: { x: 32, y: 32 }, // 2rem = 32px
    weather: { x: 0, y: 0 }, // Will be centered
    news: { x: 0, y: 0 } // Will be positioned bottom-right
  })
  const videoRef = useRef(null)
  const streamRef = useRef(null)

  useEffect(() => {
    return () => {
      // Cleanup: stop webcam stream when component unmounts
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop())
      }
    }
  }, [])

  // Real-time clock
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date())
    }, 1000)

    return () => clearInterval(timer)
  }, [])

  // Get user's current location
  const getUserLocation = () => {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('Geolocation is not supported by this browser'))
        return
      }

      navigator.geolocation.getCurrentPosition(
        (position) => {
          const { latitude, longitude } = position.coords
          resolve({ latitude, longitude })
        },
        (error) => {
          let errorMessage = 'Unable to get your location'
          switch (error.code) {
            case error.PERMISSION_DENIED:
              errorMessage = 'Location access denied by user'
              break
            case error.POSITION_UNAVAILABLE:
              errorMessage = 'Location information is unavailable'
              break
            case error.TIMEOUT:
              errorMessage = 'Location request timed out'
              break
          }
          reject(new Error(errorMessage))
        },
        {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 300000 // 5 minutes
        }
      )
    })
  }

  // Fetch real weather data from OpenWeather API
  const fetchWeatherData = async (lat, lon) => {
    setWeatherLoading(true)
    setWeatherError(null)
    
    try {
      const response = await fetch(
        `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&appid=d4dedf23343f89144698209bfdf71833&units=metric`
      )
      
      if (!response.ok) {
        throw new Error(`Weather API error: ${response.status}`)
      }
      
      const data = await response.json()
      
      const weatherData = {
        temperature: Math.round(data.main.temp),
        condition: data.weather[0].main,
        location: data.name,
        humidity: data.main.humidity,
        windSpeed: Math.round(data.wind.speed * 3.6), // Convert m/s to km/h
        description: data.weather[0].description,
        feelsLike: Math.round(data.main.feels_like),
        pressure: data.main.pressure
      }
      
      setWeather(weatherData)
    } catch (error) {
      console.error('Weather fetch error:', error)
      setWeatherError('Failed to fetch weather data')
      
      // Fallback to mock data
      const mockWeather = {
        temperature: 22,
        condition: 'Sunny',
        location: 'Your Location',
        humidity: 65,
        windSpeed: 12,
        description: 'clear sky',
        feelsLike: 24,
        pressure: 1013
      }
      setWeather(mockWeather)
    } finally {
      setWeatherLoading(false)
    }
  }

  useEffect(() => {
    // Get user location and fetch weather data
    const initializeWeather = async () => {
      try {
        const location = await getUserLocation()
        setUserLocation(location)
        await fetchWeatherData(location.latitude, location.longitude)
      } catch (error) {
        console.error('Location error:', error)
        setLocationError(error.message)
        
        // Fallback to San Francisco if location fails
        await fetchWeatherData(37.7749, -122.4194) // San Francisco coordinates
      }
    }

    initializeWeather()
    
    // Set initial positions for weather and news widgets
    const centerX = (window.innerWidth - 350) / 2 - 32 // 350px is max-width, 32px is padding
    const centerY = (window.innerHeight - 200) / 2 - 32 // Approximate widget height
    const rightX = window.innerWidth - 400 - 32 // 400px is news widget width, 32px is padding
    const bottomY = window.innerHeight - 400 - 32 // 400px is news widget height, 32px is padding
    
    setWidgetPositions(prev => ({
      ...prev,
      weather: { x: centerX, y: centerY },
      news: { x: rightX, y: bottomY }
    }))
  }, [])

  // Mock news data (in a real app, you'd fetch from a news API)
  useEffect(() => {
    const mockNews = [
      {
        title: "Tech Innovation Reaches New Heights",
        summary: "Latest developments in AR technology show promising results for consumer applications.",
        time: "2 hours ago"
      },
      {
        title: "Climate Summit Addresses Global Challenges",
        summary: "World leaders gather to discuss sustainable solutions for environmental issues.",
        time: "4 hours ago"
      },
      {
        title: "Space Exploration Mission Success",
        summary: "New satellite deployment opens doors for advanced communication networks.",
        time: "6 hours ago"
      }
    ]
    setNews(mockNews)
  }, [])

  // Carousel data
  const carouselItems = [
    { id: 'maps', name: 'Maps', icon: '🗺️' },
    { id: 'youtube', name: 'YouTube', icon: '📺' },
    { id: 'camera', name: 'Camera', icon: '📷' },
    { id: 'chat', name: 'Chat', icon: '💬' },
    { id: 'music', name: 'Music', icon: '🎵' },
    { id: 'settings', name: 'Settings', icon: '⚙️' },
    { id: 'gallery', name: 'Gallery', icon: '🖼️' },
    { id: 'notes', name: 'Notes', icon: '📝' }
  ]

  // Gesture control handlers for ESP32
  const handleGestureCommand = (command) => {
    const now = Date.now()
    const commandUpper = command.toUpperCase()
    
    // Debounce: ignore same gesture within 200ms
    if (lastGestureRef.current.command === commandUpper && 
        now - lastGestureRef.current.timestamp < 200) {
      console.log('Gesture debounced:', commandUpper)
      return
    }
    
    lastGestureRef.current = { command: commandUpper, timestamp: now }
    
    console.log('ESP32 Gesture command received:', command)
    console.log('Carousel visible state:', carouselVisible)
    
    switch (commandUpper) {
      case 'LEFT':
        console.log('Processing LEFT gesture')
        // Always open carousel and move left
        if (!carouselVisible) {
          setCarouselVisible(true)
          console.log('Opening carousel for LEFT gesture')
        }
        setCarouselIndex(prev => {
          const newIndex = (prev - 1 + carouselItems.length) % carouselItems.length
          console.log('Carousel moved left:', prev, '->', newIndex)
          return newIndex
        })
        break
      case 'RIGHT':
        console.log('Processing RIGHT gesture')
        // Always open carousel and move right
        if (!carouselVisible) {
          setCarouselVisible(true)
          console.log('Opening carousel for RIGHT gesture')
        }
        setCarouselIndex(prev => {
          const newIndex = (prev + 1) % carouselItems.length
          console.log('Carousel moved right:', prev, '->', newIndex)
          return newIndex
        })
        break
      case 'CLICK':
        // Toggle carousel visibility
        setCarouselVisible(prev => {
          const newState = !prev
          console.log('Carousel toggled:', newState ? 'opened' : 'closed')
          return newState
        })
        break
      case 'MENU':
        // Toggle carousel visibility (alternative to CLICK)
        setCarouselVisible(prev => {
          const newState = !prev
          console.log('Carousel toggled via MENU:', newState ? 'opened' : 'closed')
          return newState
        })
        break
      case 'BACK':
        // Close carousel if open
        if (carouselVisible) {
          setCarouselVisible(false)
          console.log('Carousel closed via BACK gesture')
        }
        break
      default:
        console.log('Unknown ESP32 gesture command:', command)
    }
  }

  // WebSocket connection for real-time ESP32 gesture control
  useEffect(() => {
    const connectWebSocket = () => {
      try {
        // Connect to WebSocket server
        wsRef.current = new WebSocket('ws://localhost:3001')
        
        wsRef.current.onopen = () => {
          console.log('WebSocket connected to gesture server')
          setGestureConnected(true)
          setGestureError(null)
        }
        
        wsRef.current.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data)
            const gesture = data.gesture
            
            console.log('WebSocket gesture received:', gesture)
            console.log('Carousel visible:', carouselVisible)
            console.log('Current carousel index:', carouselIndex)
            
            // Process gesture if it's not "NONE"
            if (gesture && gesture.trim() !== 'NONE') {
              handleGestureCommand(gesture.trim())
            }
          } catch (error) {
            console.error('Error parsing WebSocket message:', error)
          }
        }
        
        wsRef.current.onclose = () => {
          console.log('WebSocket disconnected')
          setGestureConnected(false)
          setGestureError('WebSocket connection lost')
          
          // Attempt to reconnect after 2 seconds
          setTimeout(connectWebSocket, 2000)
        }
        
        wsRef.current.onerror = (error) => {
          console.error('WebSocket error:', error)
          setGestureConnected(false)
          setGestureError('WebSocket connection failed')
        }
        
      } catch (error) {
        console.error('Error creating WebSocket:', error)
        setGestureConnected(false)
        setGestureError('Failed to create WebSocket connection')
      }
    }

    // Connect to WebSocket
    connectWebSocket()

    // Cleanup on unmount
    return () => {
      if (wsRef.current) {
        wsRef.current.close()
      }
    }
  }, [])

  // ESP32 gesture control replaces keyboard input
  // All carousel control is now handled via ESP32 gestures:
  // - MENU/CLICK: Toggle carousel visibility
  // - LEFT: Move carousel left
  // - RIGHT: Move carousel right  
  // - BACK: Close carousel

  // Drag functionality
  const handleMouseDown = (e, widgetId) => {
    e.preventDefault()
    e.stopPropagation()
    setDraggedWidget(widgetId)
    
    const currentPos = widgetPositions[widgetId]
    const startX = e.clientX - currentPos.x
    const startY = e.clientY - currentPos.y

    const handleMouseMove = (e) => {
      e.preventDefault()
      const newX = e.clientX - startX
      const newY = e.clientY - startY
      
      setWidgetPositions(prev => ({
        ...prev,
        [widgetId]: { x: newX, y: newY }
      }))
    }

    const handleMouseUp = (e) => {
      e.preventDefault()
      setDraggedWidget(null)
      document.removeEventListener('mousemove', handleMouseMove)
      document.removeEventListener('mouseup', handleMouseUp)
    }

    document.addEventListener('mousemove', handleMouseMove)
    document.addEventListener('mouseup', handleMouseUp)
  }

  const startWebcam = async () => {
    try {
      setError(null)
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { 
          width: { ideal: 1920 },
          height: { ideal: 1080 },
          facingMode: 'user'
        } 
      })
      
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        streamRef.current = stream
        setIsWebcamActive(true)
        
        // Ensure video is visible
        videoRef.current.style.display = 'block'
        videoRef.current.style.visibility = 'visible'
        
        console.log('Webcam started successfully')
      }
    } catch (err) {
      setError('Unable to access webcam. Please check permissions.')
      console.error('Webcam error:', err)
    }
  }

  const stopWebcam = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop())
      streamRef.current = null
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
    setIsWebcamActive(false)
  }

  return (
    <div className="app">
      {/* Webcam Background */}
      <div className="webcam-background">
        <video
          ref={videoRef}
          autoPlay
          muted
          playsInline
          className="webcam-video"
        />
        <div className="webcam-overlay" />
      </div>

      {/* Main Content */}
      <div className="content">
        {/* Header */}
        <header className="glass-header">
          <h1>WaveLens UI</h1>
        </header>

        {/* Webcam Control Button */}
        <div className="webcam-control">
          {!isWebcamActive ? (
            <button onClick={startWebcam} className="glass-button">
              Start Webcam
            </button>
          ) : (
            <button onClick={stopWebcam} className="glass-button">
              Stop Webcam
            </button>
          )}
        </div>

        {/* Gesture Control Status */}
        <div className="gesture-status">
          <div className={`gesture-indicator ${gestureConnected ? 'connected' : 'disconnected'}`}>
            <span className="gesture-dot"></span>
            <span className="gesture-text">
              {gestureConnected ? 'Gesture Control Connected' : 'Gesture Control Disconnected'}
            </span>
          </div>
          {gestureError && (
            <div className="gesture-error">
              <small>{gestureError}</small>
            </div>
          )}
        </div>

        {/* Error Message */}
        {error && (
          <div className="glass-error">
            <p>{error}</p>
          </div>
        )}

        {/* AR Dashboard Widgets */}
        <div className="ar-dashboard">
          {/* Date/Time Widget */}
          <div 
            className={`ar-widget datetime-widget ${draggedWidget === 'datetime' ? 'dragging' : ''}`}
            style={{
              position: 'absolute',
              left: `${widgetPositions.datetime.x}px`,
              top: `${widgetPositions.datetime.y}px`,
              zIndex: draggedWidget === 'datetime' ? 30 : 10
            }}
            onMouseDown={(e) => handleMouseDown(e, 'datetime')}
          >
            <div className="widget-header">
              <h3>Date & Time</h3>
            </div>
            <div className="datetime-content">
              <div className="time-display">
                {currentTime.toLocaleTimeString('en-US', { 
                  hour12: true, 
                  hour: '2-digit', 
                  minute: '2-digit',
                  second: '2-digit'
                })}
              </div>
              <div className="date-display">
                {currentTime.toLocaleDateString('en-US', { 
                  weekday: 'long',
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric'
                })}
              </div>
            </div>
          </div>

          {/* Weather Widget */}
          {weather && (
            <div 
              className={`ar-widget weather-widget ${draggedWidget === 'weather' ? 'dragging' : ''}`}
              style={{
                position: 'absolute',
                left: `${widgetPositions.weather.x}px`,
                top: `${widgetPositions.weather.y}px`,
                zIndex: draggedWidget === 'weather' ? 30 : 10
              }}
              onMouseDown={(e) => handleMouseDown(e, 'weather')}
            >
              <div className="widget-header">
                <h3>Weather</h3>
                <span className="location">{weather.location}</span>
              </div>
              <div className="weather-content">
                {weatherLoading ? (
                  <div className="weather-loading">
                    <div className="loading-spinner"></div>
                    <span>Loading weather...</span>
                  </div>
                ) : (
                  <>
                    <div className="temperature">
                      {weather.temperature}°C
                    </div>
                    <div className="condition">{weather.condition}</div>
                    <div className="weather-description">{weather.description}</div>
                    <div className="weather-details">
                      <span>Feels like: {weather.feelsLike}°C</span>
                      <span>Humidity: {weather.humidity}%</span>
                      <span>Wind: {weather.windSpeed} km/h</span>
                      <span>Pressure: {weather.pressure} hPa</span>
                    </div>
                    {weatherError && (
                      <div className="weather-error">
                        <small>{weatherError}</small>
                      </div>
                    )}
                    {locationError && (
                      <div className="location-error">
                        <small>Location: {locationError}</small>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          )}

          {/* News Widget */}
          <div 
            className={`ar-widget news-widget ${draggedWidget === 'news' ? 'dragging' : ''}`}
            style={{
              position: 'absolute',
              left: `${widgetPositions.news.x}px`,
              top: `${widgetPositions.news.y}px`,
              zIndex: draggedWidget === 'news' ? 30 : 10
            }}
            onMouseDown={(e) => handleMouseDown(e, 'news')}
          >
            <div className="widget-header">
              <h3>Latest News</h3>
            </div>
            <div className="news-content">
              {news.map((article, index) => (
                <div key={index} className="news-item">
                  <h4 className="news-title">{article.title}</h4>
                  <p className="news-summary">{article.summary}</p>
                  <span className="news-time">{article.time}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Carousel Menu */}
        {carouselVisible && (
          <div className="carousel-container">
            <div className="carousel-wrapper">
              <div className="carousel-track">
                {carouselItems.map((item, index) => {
                  const offset = index - carouselIndex
                  const isActive = index === carouselIndex
                  const isLeft = offset < 0
                  const isRight = offset > 0
                  
                  return (
                    <div 
                      key={item.id} 
                      className={`carousel-card ${isActive ? 'active' : ''} ${isLeft ? 'left' : ''} ${isRight ? 'right' : ''}`}
                      style={{
                        transform: `translateX(${offset * 100}px) translateZ(${Math.abs(offset) * -50}px) rotateY(${offset * 20}deg) scale(${isActive ? 1 : 0.8})`,
                        zIndex: isActive ? 10 : 5 - Math.abs(offset)
                      }}
                    >
                      <div className="card-icon">{item.icon}</div>
                      <div className="card-name">{item.name}</div>
                    </div>
                  )
                })}
              </div>
            </div>
            <div className="carousel-indicators">
              {carouselItems.map((_, index) => (
                <div
                  key={index}
                  className={`indicator ${index === carouselIndex ? 'active' : ''}`}
                />
              ))}
            </div>
          </div>
        )}

      </div>
    </div>
  )
}

export default App
